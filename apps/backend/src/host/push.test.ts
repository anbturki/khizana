import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { fixtureMiniApp } from "@khizana/mini-app-fixture";
import { HOST_LIMITS } from "@khizana/shared/host";
import { z } from "zod";
import { PUSH_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { PUSH_PAYLOAD_MAX_BYTES, PUSH_TTL_SECONDS } from "../modules/notify/adapters/push-sender";
import { PUSH_ANSWERS } from "../modules/notify/core/push-transport";
import { PUSH_ERROR_CODES } from "../modules/notify/core/push-use-cases";
import {
  createMemoryPushTransport,
  type MemoryPushTransport,
} from "../modules/notify/testing/memory-push-transport";
import {
  DEFAULT_GRANT,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "fixture";
const GRANT: readonly HostPermission[] = [...DEFAULT_GRANT, "notify.send"];
const VAPID = {
  subject: "mailto:ops@khizana.test",
  publicKey: "BPublicKeyForTests",
  privateKey: "private-scalar",
};
const FCM = "https://fcm.googleapis.com/fcm/send";
const APPLE = "https://web.push.apple.com/QGuQyavXutnMH";
const UNCOMPRESSED_POINT = 0x04;
const POINT_BYTES = 65;
const AUTH_BYTES = 16;

const item = z.object({
  id: z.string(),
  endpoint: z.string(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  lastSuccessAt: z.string().nullable(),
});
const list = z.object({
  object: z.literal("list"),
  data: z.array(item),
  hasMore: z.boolean(),
  nextCursor: z.null(),
});
const errorCode = z.object({ code: z.string() });
const payload = z.object({
  title: z.string(),
  body: z.string(),
  url: z.string(),
  notificationId: z.string(),
});

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

function browserKeys() {
  const point = crypto.getRandomValues(new Uint8Array(POINT_BYTES));
  point[0] = UNCOMPRESSED_POINT;
  return {
    p256dh: base64Url(point),
    auth: base64Url(crypto.getRandomValues(new Uint8Array(AUTH_BYTES))),
  };
}

function endpoint(): string {
  return `${FCM}/${crypto.randomUUID()}`;
}

function path(h: HostHarness, rest: string, workspaceId = h.ws.a): string {
  return workspacePath(workspaceId, `/push${rest}`);
}

function subscribe(h: HostHarness, as: string, url: string, workspaceId = h.ws.a) {
  return h.call("POST", path(h, "/subscriptions", workspaceId), {
    as,
    body: { endpoint: url, keys: browserKeys(), expirationTime: null, userAgent: "Firefox" },
  });
}

async function listed(h: HostHarness, as: string) {
  const result = await h.call("GET", path(h, "/subscriptions"), { as });
  expect(result.status).toBe(200);
  return list.parse(result.body).data;
}

function audited(h: HostHarness, action: string) {
  return h.audit.events.filter((event) => event.action === action);
}

function withPush(work: (h: HostHarness, transport: MemoryPushTransport) => Promise<void>) {
  const transport = createMemoryPushTransport();
  return withHost({ apps: [fixtureMiniApp], env: { push: VAPID }, pushTransport: transport }, (h) =>
    work(h, transport),
  );
}

describe("web push", () => {
  test("the config is off without VAPID keys and carries the public key with them", async () => {
    await withHost({ apps: [] }, async (h) => {
      const off = await h.call("GET", path(h, "/config"), { as: h.users.viewer });
      expect(off).toMatchObject({ status: 200, body: { enabled: false, publicKey: null } });
    });
    await withPush(async (h) => {
      const on = await h.call("GET", path(h, "/config"), { as: h.users.viewer });
      expect(on).toMatchObject({
        status: 200,
        body: { enabled: true, publicKey: VAPID.publicKey },
      });
    });
  });

  test("a member subscribes, re-subscribes in place, lists their own and revokes, all audited", async () => {
    await withPush(async (h) => {
      const url = endpoint();
      const first = await subscribe(h, h.users.viewer, url);
      const again = await subscribe(h, h.users.viewer, url);
      await subscribe(h, h.users.owner, endpoint());

      expect(first.status).toBe(201);
      expect(again.status).toBe(201);
      const created = item.parse(first.body);
      expect(item.parse(again.body).id).toBe(created.id);
      expect(created).toMatchObject({ endpoint: url, userAgent: "Firefox", lastSuccessAt: null });

      const own = await listed(h, h.users.viewer);
      expect(own.map((row) => row.id)).toEqual([created.id]);

      const revoked = await h.call("DELETE", path(h, `/subscriptions/${created.id}`), {
        as: h.users.viewer,
      });
      expect(revoked.status).toBe(204);
      expect(await listed(h, h.users.viewer)).toEqual([]);

      expect(audited(h, PUSH_AUDIT_ACTIONS.subscribed)).toHaveLength(3);
      expect(audited(h, PUSH_AUDIT_ACTIONS.listed)).toHaveLength(2);
      expect(audited(h, PUSH_AUDIT_ACTIONS.revoked)).toMatchObject([
        { target: { kind: "push_subscription", id: created.id }, result: "success" },
      ]);
    });
  });

  test("another member, another workspace or an unknown id never reaches a subscription", async () => {
    await withPush(async (h) => {
      const url = endpoint();
      const mine = item.parse((await subscribe(h, h.users.viewer, url)).body);

      const otherMember = await subscribe(h, h.users.editor, url);
      const otherWorkspace = await subscribe(h, h.users.outsider, url, h.ws.b);
      expect(otherMember.status).toBe(409);
      expect(errorCode.parse(otherMember.body).code).toBe(PUSH_ERROR_CODES.endpointTaken);
      expect(otherWorkspace.status).toBe(409);

      const byEditor = await h.call("DELETE", path(h, `/subscriptions/${mine.id}`), {
        as: h.users.editor,
      });
      const fromB = await h.call("DELETE", path(h, `/subscriptions/${mine.id}`, h.ws.b), {
        as: h.users.outsider,
      });
      const unknown = await h.call("DELETE", path(h, `/subscriptions/${crypto.randomUUID()}`), {
        as: h.users.viewer,
      });
      const outsiderList = await h.call("GET", path(h, "/subscriptions"), {
        as: h.users.outsider,
      });
      expect([byEditor.status, fromB.status, unknown.status, outsiderList.status]).toEqual([
        404, 404, 404, 404,
      ]);
      expect((await listed(h, h.users.viewer)).map((row) => row.id)).toEqual([mine.id]);
      expect(await listed(h, h.users.editor)).toEqual([]);
    });
  });

  test.each([
    "https://evil.test/push",
    "http://fcm.googleapis.com/fcm/send/x",
    "https://user:pass@fcm.googleapis.com/fcm/send/x",
    "https://fcm.googleapis.com:8443/fcm/send/x",
    "https://fcm.googleapis.com.evil.test/fcm/send/x",
    "https://evilpush.apple.com/x",
  ])("an endpoint that is not a Web Push service is refused: %s", async (url) => {
    await withPush(async (h) => {
      const result = await subscribe(h, h.users.viewer, url);
      expect(result.status).toBe(422);
      expect(await listed(h, h.users.viewer)).toEqual([]);
    });
  });

  test("Web Push service endpoints are accepted", async () => {
    await withPush(async (h) => {
      expect((await subscribe(h, h.users.viewer, `${FCM}/abc`)).status).toBe(201);
      expect((await subscribe(h, h.users.viewer, APPLE)).status).toBe(201);
    });
  });

  test("a notification is pushed to each subscribed browser, and a gone one is removed", async () => {
    await withPush(async (h, transport) => {
      expect((await install(h, h.ws.a, APP, { grant: GRANT })).status).toBe(201);
      const pushOn = { app: APP, category: "all", channel: "push", enabled: true };
      const setting = await h.call("PUT", workspacePath(h.ws.a, "/notification_settings"), {
        as: h.users.viewer,
        body: pushOn,
      });
      expect(setting.status).toBe(200);
      const kept = endpoint();
      const gone = endpoint();
      await subscribe(h, h.users.viewer, kept);
      await subscribe(h, h.users.viewer, gone);
      await subscribe(h, h.users.owner, endpoint());
      transport.answerFor(gone, { kind: PUSH_ANSWERS.gone });

      const sent = await h.call("POST", workspacePath(h.ws.a, `/apps/${APP}/probes/p1/notify`), {
        as: h.users.editor,
        body: { title: "Probe ready", body: "\u00e9".repeat(HOST_LIMITS.notifyBodyChars) },
      });
      expect(sent.status).toBe(200);

      const pushed = transport.sent;
      expect(pushed.map((push) => push.target.endpoint).sort()).toEqual([kept, gone].sort());
      const [first] = pushed;
      if (first === undefined) throw new Error("Nothing was pushed.");
      const message = payload.parse(JSON.parse(first.request.payload));
      expect(message.title).toBe("Probe ready");
      expect(message.url).not.toContain("/api");
      expect(first.request).toMatchObject({
        ttlSeconds: PUSH_TTL_SECONDS,
        urgency: "normal",
        topic: message.notificationId.replaceAll("-", ""),
      });
      expect(new TextEncoder().encode(first.request.payload).length).toBeLessThanOrEqual(
        PUSH_PAYLOAD_MAX_BYTES,
      );

      const left = await listed(h, h.users.viewer);
      expect(left.map((row) => row.endpoint)).toEqual([kept]);
      expect(left[0]?.lastSuccessAt).not.toBeNull();
    });
  });
});
