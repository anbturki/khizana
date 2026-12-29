import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { FIXTURE_AUDIT_VERBS, fixtureMiniApp, PROBE_KIND } from "@khizana/mini-app-fixture";
import { z } from "zod";
import { FILE_AUDIT_ACTIONS, JOB_RUN_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import {
  DEFAULT_GRANT,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "fixture";
const apps = [fixtureMiniApp];
const PORT_GRANT: readonly HostPermission[] = [
  ...DEFAULT_GRANT,
  "files.read",
  "files.write",
  "notify.send",
  "scheduler.write",
  "events.publish",
];
const WEB_ORIGIN = "http://localhost:3960";
const MINUTE_MS = 60_000;

const saved = z.object({ fileId: z.string(), href: z.string() });
const scheduled = z.object({ scheduleId: z.string(), runAt: z.string() });
const published = z.object({ eventId: z.string() });
const inbox = z.object({ data: z.array(z.object({ app: z.string(), title: z.string() })) });
const runs = z.object({ data: z.array(z.object({ name: z.string(), status: z.string() })) });

function operation(workspaceId: string, rest: string): string {
  return workspacePath(workspaceId, `/apps/${APP}${rest}`);
}

function appAction(verb: string): string {
  return `${APP}.${PROBE_KIND}.${verb}`;
}

// The tick is the one cross-workspace path, so it also sees installations other tests committed.
function auditedAs(h: HostHarness, action: string) {
  return h.audit.events.filter((event) => event.workspaceId === h.ws.a && event.action === action);
}

async function installWithPorts(h: HostHarness): Promise<void> {
  const installed = await install(h, h.ws.a, APP, { grant: PORT_GRANT });
  expect(installed.status).toBe(201);
}

async function saveFile(h: HostHarness, as: string, text = "hello") {
  return h.call("POST", operation(h.ws.a, "/probes/p1/files"), {
    as,
    body: { name: "note.txt", text },
  });
}

describe("a mini-app reaches the host ports through the binder", () => {
  test("files: it saves a file on its record and reads it back", async () => {
    await withHost({ apps }, async (h) => {
      await installWithPorts(h);

      const result = await saveFile(h, h.users.editor);
      expect(result.status).toBe(200);
      const file = saved.parse(result.body);
      expect(file.href.startsWith(`${WEB_ORIGIN}/files/`)).toBe(true);
      expect(file.href).not.toContain("/api");
      expect(h.objects.keys()).toHaveLength(1);
      expect(auditedAs(h, FILE_AUDIT_ACTIONS.saved)).toMatchObject([
        { actor: { userId: h.users.editor }, target: { id: file.fileId }, result: "success" },
      ]);

      const read = await h.call("GET", operation(h.ws.a, `/files/${file.fileId}`), {
        as: h.users.viewer,
      });
      expect(read).toMatchObject({
        status: 200,
        body: { file: { name: "note.txt", text: "hello" } },
      });
    });
  });

  test("notify: it notifies every member, in the inbox and by email", async () => {
    await withHost({ apps }, async (h) => {
      await installWithPorts(h);

      const sent = await h.call("POST", operation(h.ws.a, "/probes/p1/notify"), {
        as: h.users.editor,
        body: { title: "Probe ready", body: "It answered." },
      });
      expect(sent).toMatchObject({ status: 200, body: { notified: 3 } });

      const listed = await h.call("GET", workspacePath(h.ws.a, "/notifications"), {
        as: h.users.viewer,
      });
      expect(inbox.parse(listed.body).data).toMatchObject([{ app: APP, title: "Probe ready" }]);
      const mailed = h.email.sent.map((message) => message.to);
      expect(mailed.sort()).toEqual(
        [h.users.owner, h.users.editor, h.users.viewer].map((id) => `${id}@example.test`).sort(),
      );
      for (const message of h.email.sent) expect(message.html).not.toContain("/api/");
    });
  });

  test("scheduler: a scheduled job runs through the in-process executor as its scheduler", async () => {
    await withHost({ apps }, async (h) => {
      await installWithPorts(h);
      const runAt = new Date(Date.now() + MINUTE_MS);

      const result = await h.call("POST", operation(h.ws.a, "/probes/p1/schedule"), {
        as: h.users.editor,
        body: { runAt: runAt.toISOString() },
      });
      expect(result.status).toBe(200);
      expect(scheduled.parse(result.body).runAt).toBe(runAt.toISOString());
      expect(auditedAs(h, appAction(FIXTURE_AUDIT_VERBS.touched))).toEqual([]);

      await h
        .host()
        .durable.runtimeFor("in_process")
        .tick(new Date(runAt.getTime() + MINUTE_MS));

      expect(auditedAs(h, appAction(FIXTURE_AUDIT_VERBS.touched))).toMatchObject([
        { actor: { kind: "job", userId: h.users.editor }, source: "job", target: { id: "p1" } },
      ]);
      expect(auditedAs(h, JOB_RUN_AUDIT_ACTIONS.succeeded)).toHaveLength(1);
      const listed = await h.call("GET", workspacePath(h.ws.a, "/job_runs"), { as: h.users.owner });
      expect(runs.parse(listed.body).data).toMatchObject([
        { name: "touch_probe", status: "succeeded" },
      ]);
    });
  });

  test("events: a published event reaches the subscriber", async () => {
    await withHost({ apps }, async (h) => {
      await installWithPorts(h);

      const result = await h.call("POST", operation(h.ws.a, "/probes/p1/publish"), {
        as: h.users.editor,
      });
      expect(result.status).toBe(200);
      published.parse(result.body);

      expect(auditedAs(h, appAction(FIXTURE_AUDIT_VERBS.received))).toMatchObject([
        { actor: { kind: "job", userId: h.users.editor }, source: "job", target: { id: "p1" } },
      ]);
    });
  });
});

describe("a mini-app without the permission cannot reach the port", () => {
  const calls = [
    ["files.write", "POST", "/probes/p1/files", { name: "a.txt", text: "" }],
    ["files.read", "GET", "/files/any", undefined],
    ["notify.send", "POST", "/probes/p1/notify", { title: "Hi", body: "" }],
    ["scheduler.write", "POST", "/probes/p1/schedule", { runAt: "2099-01-01T00:00:00.000Z" }],
    ["events.publish", "POST", "/probes/p1/publish", undefined],
  ] as const;

  test.each(
    calls,
  )("%s is refused and nothing is written", async (permission, method, path, body) => {
    await withHost({ apps }, async (h) => {
      await install(h, h.ws.a, APP, { grant: DEFAULT_GRANT });

      const result = await h.call(method, operation(h.ws.a, path), { as: h.users.editor, body });
      expect(result).toMatchObject({
        status: 403,
        body: { code: "miniapp.permission_not_granted", detail: { permission } },
      });
      expect(h.objects.keys()).toEqual([]);
      expect(h.email.sent).toEqual([]);
      const schedules = await h.call("GET", workspacePath(h.ws.a, "/schedules"), {
        as: h.users.owner,
      });
      expect(schedules.body).toMatchObject({ data: [] });
    });
  });
});

describe("tenancy and roles on the port operations", () => {
  test("a viewer cannot write through a port", async () => {
    await withHost({ apps }, async (h) => {
      await installWithPorts(h);
      const result = await saveFile(h, h.users.viewer);
      expect(result).toMatchObject({ status: 403, body: { code: "forbidden" } });
      expect(h.objects.keys()).toEqual([]);
    });
  });

  test("another workspace's member gets not found, and no row is written", async () => {
    await withHost({ apps }, async (h) => {
      await installWithPorts(h);
      const result = await saveFile(h, h.users.outsider);
      expect(result).toMatchObject({ status: 404, body: { code: "not_found" } });
      expect(h.objects.keys()).toEqual([]);
      expect(auditedAs(h, FILE_AUDIT_ACTIONS.saved)).toEqual([]);
    });
  });
});
