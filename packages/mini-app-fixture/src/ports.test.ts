import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import {
  createGrantView,
  type FileView,
  HOST_SDK_VERSION,
  type HostPermission,
  type MiniApp,
  type MiniAppAuditInput,
  type MiniAppContext,
  type MiniAppPorts,
  type NotifyInput,
  PermissionNotGrantedError,
  type PublishEventInput,
  type SaveFileInput,
  type ScheduleJobInput,
  toCallable,
  validateMiniApp,
} from "@khizana/host-sdk";
import { FIXTURE_AUDIT_VERBS, fixtureMiniApp, PROBE_KIND, probeEventName } from "./index";
import { createFixtureJobs, createFixtureSubscribers } from "./jobs";

const NOW = new Date("2026-09-28T00:00:00.000Z");
const logger = createLogger({ name: "fixture-ports-test", level: "silent" });
const app: MiniApp = fixtureMiniApp({ logger, clock: () => NOW });
const probe = (id: string) => ({ kind: PROBE_KIND, id });

interface Recorded {
  readonly saved: SaveFileInput[];
  readonly notified: NotifyInput[];
  readonly scheduled: ScheduleJobInput[];
  readonly published: PublishEventInput[];
  readonly audited: MiniAppAuditInput[];
}

function fileView(input: SaveFileInput): FileView {
  return {
    id: "file-1",
    record: input.record,
    name: input.name,
    mimeType: input.mimeType,
    byteSize: input.bytes.byteLength,
    sha256: "",
    createdAt: NOW.toISOString(),
    href: "https://khizana.test/files/ws-1/file-1",
  };
}

function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function recordingPorts(recorded: Recorded): MiniAppPorts<never, HostPermission> {
  return {
    "files.write": {
      save: async (input) => {
        recorded.saved.push(input);
        return fileView(input);
      },
      attach: async () => {
        throw new Error("not used by the fixture");
      },
      remove: async () => {},
      removeAllFor: async () => 0,
    },
    "files.read": {
      get: async () => null,
      listFor: async () => [],
      read: async (fileId) => {
        const saved = recorded.saved.at(-1);
        if (fileId !== "file-1" || saved === undefined) return null;
        return { file: fileView(saved), stream: streamOf(saved.bytes) };
      },
    },
    "notify.send": {
      send: async (input) => {
        recorded.notified.push(input);
        return { notified: 3 };
      },
    },
    "scheduler.write": {
      schedule: async (input) => {
        recorded.scheduled.push(input);
        const runAt = input.runAt.toISOString();
        return { id: "schedule-1", job: input.job, key: input.key, runAt, status: "active" };
      },
      cancel: async () => false,
    },
    "events.publish": {
      publish: async (input) => {
        recorded.published.push(input);
        return { eventId: "event-1" };
      },
    },
  };
}

function context(granted: boolean) {
  const recorded: Recorded = { saved: [], notified: [], scheduled: [], published: [], audited: [] };
  const ctx: MiniAppContext<never, HostPermission> = {
    workspaceId: "ws-1",
    app: app.manifest.id,
    actor: { kind: "job", id: "fixture:touch_probe:run-1", userId: "user-1", label: "touch" },
    role: "editor",
    requestId: "run-1",
    source: "job",
    settings: {},
    permissions: createGrantView([]),
    ports: granted ? recordingPorts(recorded) : {},
    audit: {
      record: async (input) => {
        recorded.audited.push(input);
      },
    },
    members: { isMember: async (userId) => userId === "user-1" },
  };
  return { ctx, recorded };
}

function operation(id: string) {
  const found = app.operations.find((candidate) => candidate.spec.id === id);
  if (found === undefined) throw new Error(`fixture has no operation ${id}`);
  return toCallable(found);
}

async function run(id: string, input: unknown, granted = true) {
  const { ctx, recorded } = context(granted);
  const op = operation(id);
  const output = await op.handle(ctx, op.spec.input.parse(input));
  return { output: op.spec.output.parse(output), recorded };
}

describe("fixture port operations", () => {
  test("the manifest declaring every port still passes host validation", () => {
    expect(validateMiniApp(app, HOST_SDK_VERSION, { validCron: () => true })).toEqual([]);
  });

  test("save and read a probe file through the files ports", async () => {
    const { ctx, recorded } = context(true);
    const save = operation("save_probe_file");
    const saved = await save.handle(ctx, { probeId: "p1", name: "note.txt", text: "hello" });
    expect(saved).toEqual({ fileId: "file-1", href: "https://khizana.test/files/ws-1/file-1" });
    expect(recorded.saved).toMatchObject([
      { record: probe("p1"), name: "note.txt", mimeType: "text/plain" },
    ]);

    const read = operation("read_probe_file");
    expect(await read.handle(ctx, { fileId: "file-1" })).toEqual({
      file: { name: "note.txt", text: "hello" },
    });
    expect(await read.handle(ctx, { fileId: "file-2" })).toEqual({ file: null });
  });

  test("notify_probe sends every member a notification about the probe", async () => {
    const { output, recorded } = await run("notify_probe", {
      probeId: "p1",
      title: "Hi",
      body: "There",
    });
    expect(output).toEqual({ notified: 3 });
    expect(recorded.notified).toEqual([
      {
        to: { kind: "members", minRole: "viewer" },
        title: "Hi",
        body: "There",
        subject: probe("p1"),
      },
    ]);
  });

  test("schedule_probe schedules touch_probe keyed by the probe", async () => {
    const runAt = "2026-09-29T00:00:00.000Z";
    const { output, recorded } = await run("schedule_probe", { probeId: "p1", runAt });
    expect(output).toEqual({ scheduleId: "schedule-1", runAt });
    expect(recorded.scheduled).toEqual([
      { job: "touch_probe", runAt: new Date(runAt), input: { probeId: "p1" }, key: "touch:p1" },
    ]);
  });

  test("publish_probe publishes the app's own probe event", async () => {
    const { output, recorded } = await run("publish_probe", { probeId: "p1" });
    expect(output).toEqual({ eventId: "event-1" });
    expect(recorded.published).toEqual([
      { name: probeEventName("fixture"), subject: probe("p1"), data: { probeId: "p1" } },
    ]);
  });

  test.each([
    ["save_probe_file", { probeId: "p1", name: "a.txt", text: "" }],
    ["read_probe_file", { fileId: "file-1" }],
    ["notify_probe", { probeId: "p1", title: "Hi", body: "" }],
    ["schedule_probe", { probeId: "p1", runAt: "2026-09-29T00:00:00.000Z" }],
    ["publish_probe", { probeId: "p1" }],
  ])("%s refuses when its port was not granted", async (id, input) => {
    await expect(run(id, input, false)).rejects.toBeInstanceOf(PermissionNotGrantedError);
  });
});

describe("fixture jobs and subscriber", () => {
  test("touch_probe records the probe it ran for", async () => {
    const { ctx, recorded } = context(false);
    const job = createFixtureJobs().find((candidate) => candidate.spec.id === "touch_probe");
    await job?.handle(ctx, job.spec.input.parse({ probeId: "p1" }));
    expect(recorded.audited).toEqual([{ verb: FIXTURE_AUDIT_VERBS.touched, target: probe("p1") }]);
  });

  test("sweep_probes recurs daily and takes no input", () => {
    const job = createFixtureJobs().find((candidate) => candidate.spec.id === "sweep_probes");
    expect(job?.spec.recurring).toEqual({ cron: "0 3 * * *", target: "installation" });
    expect(job?.spec.input.safeParse({}).success).toBe(true);
  });

  test("the subscriber records the probe the event names", async () => {
    const { ctx, recorded } = context(false);
    const [subscriber] = createFixtureSubscribers("fixture");
    await subscriber?.handle(ctx, {
      id: "event-1",
      name: probeEventName("fixture"),
      app: "fixture",
      occurredAt: NOW.toISOString(),
      subject: { app: "fixture", ...probe("p1") },
      data: { probeId: "p1" },
    });
    expect(recorded.audited).toEqual([{ verb: FIXTURE_AUDIT_VERBS.received, target: probe("p1") }]);
  });
});
