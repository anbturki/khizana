import { describe, expect, spyOn, test } from "bun:test";
import {
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnprocessableError,
} from "@anbase/errors";
import { bindJob, type ScheduleJobInput } from "@khizana/host-sdk";
import { HOST_LIMITS, type WorkspaceRole } from "@khizana/shared/host";
import { z } from "zod";
import { SCHEDULE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import {
  type AnyJob,
  type AnySubscriber,
  createJobHarness,
  installation,
  type JobHarness,
  testApp,
} from "../testing/job-harness";

const NOW = new Date("2026-09-28T10:00:00.000Z");
const WS = "ws-a";
const OTHER_WS = "ws-b";
const USERS = { owner: "u-owner", editor: "u-editor", viewer: "u-viewer", outsider: "u-outsider" };
const EVENT = "notes.changed";

const remind: AnyJob = bindJob(
  { id: "remind", description: "Reminds about a task.", input: z.object({ taskId: z.string() }) },
  async () => {},
);
const onChange: AnySubscriber = { event: EVENT, handle: async () => {} };

const notes = testApp("notes", { jobs: [remind], publishes: [EVENT] });
const tasks = testApp("tasks", { subscribers: [onChange] });
const vault = testApp("vault", { jobs: [remind], subscribers: [onChange] });
const idle = testApp("idle", { subscribers: [onChange] });

function harness(limits = {}): JobHarness {
  return createJobHarness({
    now: NOW,
    apps: [notes, tasks, vault, idle],
    installations: [
      installation(WS, "notes", USERS.owner),
      installation(WS, "tasks", USERS.owner),
      installation(WS, "vault", USERS.owner, { audience: "owners_only" }),
      installation(WS, "idle", USERS.owner, { status: "disabled" }),
      installation(OTHER_WS, "notes", USERS.outsider),
    ],
    memberships: [
      ...(["owner", "editor", "viewer"] as const satisfies readonly WorkspaceRole[]).map(
        (role) => ({ workspaceId: WS, userId: USERS[role], role }),
      ),
      { workspaceId: OTHER_WS, userId: USERS.outsider, role: "owner" },
    ],
    limits,
  });
}

function as(userId: string, workspaceId = WS) {
  return buildCallContext({ workspaceId, actor: userActor(userId), requestId: `req-${userId}` });
}

function scheduleInput(overrides: Partial<ScheduleJobInput> = {}): ScheduleJobInput {
  return {
    job: "remind",
    runAt: new Date("2026-09-29T09:00:00.000Z"),
    input: { taskId: "t-1" },
    key: "remind:t-1",
    ...overrides,
  };
}

async function issuePathsOf(work: Promise<unknown>): Promise<readonly string[]> {
  const error = await work.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof UnprocessableError)) throw new Error("expected an unprocessable error");
  return error.issues.map((issue) => issue.path);
}

describe("scheduleJob", () => {
  test("an editor schedules a job; it runs as them and the change is audited", async () => {
    const h = harness();
    const view = await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput());

    expect(view).toMatchObject({ job: "remind", key: "remind:t-1", status: "active" });
    expect(view.runAt).toBe("2026-09-29T09:00:00.000Z");
    const [stored] = h.store.allSchedules();
    expect(stored?.runAsUserId).toBe(USERS.editor);
    expect(stored?.kind).toBe("once");

    const [row] = h.audit.events;
    expect(row?.action).toBe(SCHEDULE_AUDIT_ACTIONS.created);
    expect(row?.result).toBe("success");
    expect(row?.app).toBe("notes");
    expect(row?.actor.userId).toBe(USERS.editor);
    expect(row?.target).toEqual({ kind: "schedule", id: view.id });
    expect(row?.workspaceId).toBe(WS);
  });

  test("a replacement is audited as one even when the key was free when first looked up", async () => {
    const h = harness();
    await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput());
    spyOn(h.store.schedules, "findActive").mockResolvedValueOnce(null);
    await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput());

    expect(h.audit.events.map((event) => event.action)).toEqual([
      SCHEDULE_AUDIT_ACTIONS.created,
      SCHEDULE_AUDIT_ACTIONS.replaced,
    ]);
  });

  test("a null input is refused before it reaches the store", async () => {
    const h = harness();
    const attempt = h.useCases.scheduleJob(
      as(USERS.editor),
      "notes",
      scheduleInput({ input: null }),
    );
    expect(await issuePathsOf(attempt)).toEqual(["input"]);
    expect(h.store.allSchedules()).toEqual([]);
  });

  test("the same key again replaces the schedule and is audited as a replacement", async () => {
    const h = harness();
    const first = await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput());
    const later = new Date("2026-09-30T09:00:00.000Z");
    const second = await h.useCases.scheduleJob(
      as(USERS.owner),
      "notes",
      scheduleInput({ runAt: later }),
    );

    expect(second.id).toBe(first.id);
    expect(second.runAt).toBe(later.toISOString());
    expect(h.audit.events.map((event) => event.action)).toEqual([
      SCHEDULE_AUDIT_ACTIONS.created,
      SCHEDULE_AUDIT_ACTIONS.replaced,
    ]);
  });

  test("a caller from another workspace gets not found and leaves no row", async () => {
    const h = harness();
    const work = h.useCases.scheduleJob(as(USERS.outsider), "notes", scheduleInput());
    await expect(work).rejects.toBeInstanceOf(NotFoundError);
    expect(h.store.allSchedules()).toEqual([]);
    expect(h.audit.events).toEqual([]);
  });

  test("an app the caller cannot open, or that is not installed, is not found", async () => {
    const h = harness();
    const ownersOnly = h.useCases.scheduleJob(as(USERS.editor), "vault", scheduleInput());
    await expect(ownersOnly).rejects.toBeInstanceOf(NotFoundError);
    const absent = h.useCases.scheduleJob(as(USERS.editor), "tasks-2", scheduleInput());
    await expect(absent).rejects.toBeInstanceOf(NotFoundError);
  });

  test("a viewer is refused, and the refusal is audited", async () => {
    const h = harness();
    const work = h.useCases.scheduleJob(as(USERS.viewer), "notes", scheduleInput());
    await expect(work).rejects.toBeInstanceOf(ForbiddenError);
    expect(h.store.allSchedules()).toEqual([]);
    const [row] = h.audit.events;
    expect(row?.action).toBe(SCHEDULE_AUDIT_ACTIONS.created);
    expect(row?.result).toBe("failure");
    expect(row?.reason).toBe("forbidden");
    expect(row?.actor.userId).toBe(USERS.viewer);
  });

  test("an unknown job, bad input, a reserved key and a far run time are each refused", async () => {
    const h = harness();
    const ctx = as(USERS.editor);
    const tooFar = new Date(NOW.getTime() + 400 * 86_400_000);
    const cases: readonly [ScheduleJobInput, string][] = [
      [scheduleInput({ job: "missing" }), "job"],
      [scheduleInput({ input: { taskId: 7 } }), "input.taskId"],
      [scheduleInput({ input: { taskId: "x".repeat(20_000) } }), "input"],
      [scheduleInput({ key: "host:recurring:remind" }), "key"],
      [scheduleInput({ key: "" }), "key"],
      [scheduleInput({ runAt: tooFar }), "runAt"],
      [scheduleInput({ runAt: new Date(Number.NaN) }), "runAt"],
    ];
    for (const [input, path] of cases) {
      expect(await issuePathsOf(h.useCases.scheduleJob(ctx, "notes", input))).toEqual([path]);
    }
    expect(h.store.allSchedules()).toEqual([]);
  });

  test("a workspace at its schedule limit cannot add a key, but can replace one", async () => {
    const h = harness({ schedulesPerWorkspace: 1 });
    const ctx = as(USERS.editor);
    await h.useCases.scheduleJob(ctx, "notes", scheduleInput());
    const extra = h.useCases.scheduleJob(ctx, "notes", scheduleInput({ key: "remind:t-2" }));
    expect(await issuePathsOf(extra)).toEqual(["key"]);
    await h.useCases.scheduleJob(ctx, "notes", scheduleInput({ input: { taskId: "t-9" } }));
    expect(h.store.allSchedules()).toHaveLength(1);
  });
});

describe("cancelSchedule", () => {
  test("an editor cancels a schedule; the cancellation is audited", async () => {
    const h = harness();
    const view = await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput());
    expect(await h.useCases.cancelSchedule(as(USERS.editor), "notes", "remind:t-1")).toBe(true);
    const row = h.audit.events.at(-1);
    expect(row?.action).toBe(SCHEDULE_AUDIT_ACTIONS.cancelled);
    expect(row?.target).toEqual({ kind: "schedule", id: view.id });
    expect(h.store.allSchedules()[0]?.status).toBe("cancelled");
  });

  test("an unknown or host-owned key cancels nothing and writes no row", async () => {
    const h = harness();
    const ctx = as(USERS.editor);
    expect(await h.useCases.cancelSchedule(ctx, "notes", "remind:none")).toBe(false);
    expect(await h.useCases.cancelSchedule(ctx, "notes", "host:recurring:remind")).toBe(false);
    expect(h.audit.events).toEqual([]);
  });

  test("a viewer is refused and an outsider is not found", async () => {
    const h = harness();
    await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput());
    const viewer = h.useCases.cancelSchedule(as(USERS.viewer), "notes", "remind:t-1");
    await expect(viewer).rejects.toBeInstanceOf(ForbiddenError);
    const outsider = h.useCases.cancelSchedule(as(USERS.outsider), "notes", "remind:t-1");
    const inOwnWorkspace = h.useCases.cancelSchedule(
      as(USERS.outsider, OTHER_WS),
      "notes",
      "remind:t-1",
    );
    await expect(outsider).rejects.toBeInstanceOf(NotFoundError);
    expect(await inOwnWorkspace).toBe(false);
    expect(h.store.allSchedules()[0]?.status).toBe("active");
  });
});

describe("publishEvent", () => {
  test("stores the event and queues one delivery per installed subscriber, as the publisher", async () => {
    const h = harness();
    const subject = { kind: "note", id: "n-1" };
    const { eventId } = await h.useCases.publishEvent(as(USERS.editor), "notes", {
      name: EVENT,
      subject,
      data: { changed: ["title"] },
    });

    const event = await h.store.events.find(WS, eventId);
    expect(event?.subject).toEqual({ app: "notes", ...subject });
    expect(event?.actor).toEqual({ kind: "user", id: USERS.editor, userId: USERS.editor });
    const runs = h.store.allRuns();
    expect(runs.map((run) => run.app).sort()).toEqual(["tasks", "vault"]);
    for (const run of runs) {
      expect(run).toMatchObject({
        handlerKind: "app_subscriber",
        handler: EVENT,
        triggerKind: "event",
        triggerId: eventId,
        runAsUserId: USERS.editor,
        status: "dispatched",
      });
    }
    expect(h.dispatched.map((ref) => ref.runId).sort()).toEqual(runs.map((run) => run.id).sort());
  });

  test("an event the app does not declare, or too much data, is refused", async () => {
    const h = harness();
    const ctx = as(USERS.editor);
    const undeclared = h.useCases.publishEvent(ctx, "notes", { name: "notes.other", data: {} });
    expect(await issuePathsOf(undeclared)).toEqual(["name"]);
    const tooBig = h.useCases.publishEvent(ctx, "notes", {
      name: EVENT,
      data: { blob: "x".repeat(20_000) },
    });
    expect(await issuePathsOf(tooBig)).toEqual(["data"]);
    expect(h.store.allRuns()).toEqual([]);
  });

  test("the event keeps its publisher's audience and starts a chain at no hops", async () => {
    const h = harness();
    const { eventId } = await h.useCases.publishEvent(as(USERS.editor), "notes", {
      name: EVENT,
      data: {},
    });
    expect(await h.store.events.find(WS, eventId)).toMatchObject({
      publisherAudience: "all_members",
      hops: 0,
    });
  });

  test("an event published from a delivery carries its hops, and a chain past the limit stops", async () => {
    const h = harness();
    const input = { name: EVENT, data: {} };
    const atLimit = { ...as(USERS.editor), eventHops: HOST_LIMITS.eventChainMaxHops };
    const { eventId } = await h.useCases.publishEvent(atLimit, "notes", input);
    expect((await h.store.events.find(WS, eventId))?.hops).toBe(HOST_LIMITS.eventChainMaxHops);

    const pastLimit = { ...atLimit, eventHops: HOST_LIMITS.eventChainMaxHops + 1 };
    const runs = h.store.allRuns().length;
    expect(await issuePathsOf(h.useCases.publishEvent(pastLimit, "notes", input))).toEqual([
      "name",
    ]);
    expect(h.store.allRuns()).toHaveLength(runs);
  });

  test("an app publishing past its hourly allowance is rate limited", async () => {
    const h = harness({ eventsPerAppPerHour: 2 });
    const input = { name: EVENT, data: {} };
    await h.useCases.publishEvent(as(USERS.editor), "notes", input);
    await h.useCases.publishEvent(as(USERS.editor), "notes", input);
    await expect(h.useCases.publishEvent(as(USERS.editor), "notes", input)).rejects.toBeInstanceOf(
      RateLimitedError,
    );
  });

  test("a viewer is refused and an outsider is not found", async () => {
    const h = harness();
    const input = { name: EVENT, data: {} };
    await expect(h.useCases.publishEvent(as(USERS.viewer), "notes", input)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      h.useCases.publishEvent(as(USERS.outsider), "notes", input),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(h.store.allRuns()).toEqual([]);
  });
});

describe("listSchedules", () => {
  test("lists schedules of apps the caller can open, and hides the rest", async () => {
    const h = harness();
    await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput());
    await h.useCases.scheduleJob(as(USERS.owner), "vault", scheduleInput({ key: "secret" }));

    const editorPage = await h.useCases.listSchedules(as(USERS.viewer), {});
    expect(editorPage.items.map((item) => [item.app, item.key])).toEqual([["notes", "remind:t-1"]]);
    expect(editorPage.items[0]).toMatchObject({ kind: "once", cron: null, status: "active" });
    const ownerPage = await h.useCases.listSchedules(as(USERS.owner), {});
    expect(ownerPage.items.map((item) => item.app).sort()).toEqual(["notes", "vault"]);
  });

  test("an app filter the caller cannot open, and another workspace, are not found", async () => {
    const h = harness();
    const hidden = h.useCases.listSchedules(as(USERS.viewer), { app: "vault" });
    await expect(hidden).rejects.toBeInstanceOf(NotFoundError);
    const outsider = h.useCases.listSchedules(as(USERS.outsider), {});
    await expect(outsider).rejects.toBeInstanceOf(NotFoundError);
  });

  test("the page size is capped", async () => {
    const h = harness({ schedulesMaxPageSize: 2 });
    for (const key of ["a", "b", "c"]) {
      await h.useCases.scheduleJob(as(USERS.editor), "notes", scheduleInput({ key }));
    }
    const page = await h.useCases.listSchedules(as(USERS.viewer), { limit: 50 });
    expect(page.items).toHaveLength(2);
    expect(page.hasMore).toBe(true);
    const next = await h.useCases.listSchedules(as(USERS.viewer), {
      cursor: page.nextCursor ?? undefined,
    });
    expect(next.items).toHaveLength(1);
  });
});

describe("listJobRuns", () => {
  async function withOneRun(h: JobHarness) {
    await h.useCases.publishEvent(as(USERS.editor), "notes", { name: EVENT, data: {} });
    await h.store.queue.enqueue([
      {
        workspaceId: WS,
        handlerKind: "platform",
        handler: "notify.deliver",
        triggerKind: "host",
        triggerId: "n-1",
        dueAt: NOW,
        input: {},
      },
    ]);
  }

  test("an owner sees runs of every app, the host's own included", async () => {
    const h = harness();
    await withOneRun(h);
    const page = await h.useCases.listJobRuns(as(USERS.owner), {});
    expect(page.items.map((run) => run.app).sort()).toEqual(["platform", "tasks", "vault"]);
    const failedOnly = await h.useCases.listJobRuns(as(USERS.owner), { status: "failed" });
    expect(failedOnly.items).toEqual([]);
  });

  test("an editor is refused, and another workspace's owner is not found", async () => {
    const h = harness();
    await withOneRun(h);
    await expect(h.useCases.listJobRuns(as(USERS.editor), {})).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(h.useCases.listJobRuns(as(USERS.outsider), {})).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const ownWorkspace = await h.useCases.listJobRuns(as(USERS.outsider, OTHER_WS), {});
    expect(ownWorkspace.items).toEqual([]);
  });
});
