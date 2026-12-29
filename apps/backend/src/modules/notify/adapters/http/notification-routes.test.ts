import { describe, expect, test } from "bun:test";
import { errorPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import { memoryRateLimiter, type RateLimiterPort } from "@anbase/rate-limit";
import { Elysia } from "elysia";
import type { ActorResolver } from "../../../shared/call-context";
import { userActor } from "../../../shared/testing/call-context";
import {
  APPS,
  createNotifyHarness,
  type NotifyHarness,
  USERS,
  WS,
} from "../../testing/notify-harness";
import {
  notificationRoutes,
  UNSUBSCRIBE_RATE_LIMIT,
  unsubscribeRoutes,
} from "./notification-routes";

const USER_HEADER = "x-test-user";
const JSON_TYPE = "application/json";
const FORM_TYPE = "application/x-www-form-urlencoded";
const ONE_CLICK_BODY = "List-Unsubscribe=One-Click";
const logger = createLogger({ name: "notify-routes-test", level: "silent" });

const resolveActor: ActorResolver = async (request) => {
  const userId = request.headers.get(USER_HEADER);
  return userId === null ? null : userActor(userId);
};

const TOO_MANY_REQUESTS = 429;

function unsubscribeLimiter(): RateLimiterPort {
  return memoryRateLimiter({ ...UNSUBSCRIBE_RATE_LIMIT });
}

function app(h: NotifyHarness, rateLimiter: RateLimiterPort = unsubscribeLimiter()) {
  return new Elysia()
    .use(errorPlugin(logger))
    .use(notificationRoutes({ notify: h.notify, caller: { resolveActor, source: "web" } }))
    .use(unsubscribeRoutes({ notify: h.notify, rateLimiter }));
}

interface CallOptions {
  readonly as?: string;
  readonly body?: unknown;
}

async function call(h: NotifyHarness, method: string, path: string, options: CallOptions = {}) {
  const headers = new Headers({ "content-type": JSON_TYPE });
  if (options.as !== undefined) headers.set(USER_HEADER, options.as);
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  const response = await app(h).handle(
    new Request(`http://api.test${path}`, { method, headers, body }),
  );
  const text = await response.text();
  return { status: response.status, body: text === "" ? null : JSON.parse(text) };
}

describe("notification routes", () => {
  test("an unauthenticated call is 401 before its body is validated", async () => {
    const h = createNotifyHarness();
    const result = await call(h, "POST", `/api/workspaces/${WS.a}/notifications/mark_read`, {
      body: { nonsense: true },
    });
    expect(result.status).toBe(401);
  });

  test("lists the caller's notifications as a page with ISO times", async () => {
    const h = createNotifyHarness();
    await h.notify.sendNotification(h.ctx(WS.a, USERS.owner), APPS.shared, {
      to: { kind: "users", userIds: [USERS.viewer] },
      title: "Hello",
      body: "",
    });

    const result = await call(h, "GET", `/api/workspaces/${WS.a}/notifications?unread=true`, {
      as: USERS.viewer,
    });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ object: "list", hasMore: false, nextCursor: null });
    expect(result.body.data).toHaveLength(1);
    expect(result.body.data[0]).toMatchObject({ title: "Hello", readAt: null, subject: null });
    expect(result.body.data[0].createdAt).toBe("2026-09-28T10:00:00.000Z");
  });

  test("another workspace is 404", async () => {
    const h = createNotifyHarness();
    const result = await call(h, "GET", `/api/workspaces/${WS.b}/notifications`, {
      as: USERS.viewer,
    });
    expect(result.status).toBe(404);
  });

  test("mark_read takes ids or before, not both", async () => {
    const h = createNotifyHarness();
    const path = `/api/workspaces/${WS.a}/notifications/mark_read`;
    const both = await call(h, "POST", path, {
      as: USERS.viewer,
      body: { ids: ["n-1"], before: "2026-09-28T10:00:00Z" },
    });
    const before = await call(h, "POST", path, {
      as: USERS.viewer,
      body: { before: "2026-09-28T10:00:00Z" },
    });

    expect(both.status).toBe(422);
    expect(before).toEqual({ status: 200, body: { updated: 0 } });
  });

  test("a member reads and changes their own settings", async () => {
    const h = createNotifyHarness();
    const path = `/api/workspaces/${WS.a}/notification_settings`;
    const off = { app: APPS.shared, category: "all", channel: "email", enabled: false };

    const put = await call(h, "PUT", path, { as: USERS.viewer, body: off });
    const list = await call(h, "GET", path, { as: USERS.viewer });
    const badChannel = await call(h, "PUT", path, {
      as: USERS.viewer,
      body: { ...off, channel: "carrier_pigeon" },
    });

    expect(put).toEqual({ status: 200, body: off });
    expect(list.body.data).toContainEqual(off);
    expect(badChannel.status).toBe(422);
  });
});

describe("one-click unsubscribe route", () => {
  const claim = {
    workspaceId: WS.a,
    userId: USERS.viewer,
    app: APPS.shared,
    channel: "email",
  } as const;

  async function post(h: NotifyHarness, token: string, server = app(h)) {
    const url = `http://api.test/api/notifications/unsubscribe?token=${encodeURIComponent(token)}`;
    const request = new Request(url, {
      method: "POST",
      headers: { "content-type": FORM_TYPE, "cf-connecting-ip": "203.0.113.7" },
      body: ONE_CLICK_BODY,
    });
    return server.handle(request);
  }

  test("one link is limited, even when it does not verify", async () => {
    const h = createNotifyHarness();
    const server = app(h);
    for (let sent = 0; sent < UNSUBSCRIBE_RATE_LIMIT.limit; sent++) {
      expect((await post(h, "forged.token", server)).status).toBe(404);
    }
    expect((await post(h, "forged.token", server)).status).toBe(TOO_MANY_REQUESTS);
  });

  test("links fetched from one shared address are limited apart", async () => {
    const h = createNotifyHarness();
    const server = app(h);
    for (let sent = 0; sent < UNSUBSCRIBE_RATE_LIMIT.limit; sent++) {
      expect((await post(h, "forged.token", server)).status).toBe(404);
    }
    const other = await post(h, h.tokens.issue(claim), server);
    expect(other.status).toBe(204);
  });

  test("a valid token needs no session and answers 204 without a redirect", async () => {
    const h = createNotifyHarness();
    const response = await post(h, h.tokens.issue(claim));

    expect(response.status).toBe(204);
    expect(response.headers.get("location")).toBeNull();
    const settings = await h.notify.listSettings(h.ctx(WS.a, USERS.viewer));
    expect(settings).toContainEqual({
      app: APPS.shared,
      category: "all",
      channel: "email",
      enabled: false,
    });
  });

  test("the preview names the app and the channel, needs no session and acts on nothing", async () => {
    const h = createNotifyHarness();
    const token = h.tokens.issue({ ...claim, channel: "telegram" });
    const url = `/api/notifications/unsubscribe/preview?token=${encodeURIComponent(token)}`;

    const preview = await call(h, "GET", url);

    expect(preview).toEqual({
      status: 200,
      body: { app: APPS.shared, channel: "telegram" },
    });
    expect(h.audit.events).toEqual([]);
  });

  test("a preview of a bad token is 404, and previews count toward the link's limit", async () => {
    const h = createNotifyHarness();
    const server = app(h);
    const preview = () =>
      server.handle(new Request("http://api.test/api/notifications/unsubscribe/preview?token=bad"));
    for (let sent = 0; sent < UNSUBSCRIBE_RATE_LIMIT.limit; sent++) {
      expect((await preview()).status).toBe(404);
    }
    expect((await preview()).status).toBe(TOO_MANY_REQUESTS);
  });

  test("a bad token is 404 and a GET never unsubscribes", async () => {
    const h = createNotifyHarness();
    const token = h.tokens.issue(claim);
    const get = await app(h).handle(
      new Request(`http://api.test/api/notifications/unsubscribe?token=${token}`),
    );

    expect((await post(h, "forged.token")).status).toBe(404);
    expect(get.status).toBe(404);
    expect(h.audit.events).toEqual([]);
  });
});
