import { describe, expect, mock, spyOn, test } from "bun:test";
import { NotFoundError, RateLimitedError } from "@anbase/errors";
import { bindJob, type HostPermission, type MiniAppContext } from "@khizana/host-sdk";
import { HOST_LIMITS, type HostLimits, type WorkspaceRole } from "@khizana/shared/host";
import { z } from "zod";
import { JOB_RUN_AUDIT_ACTIONS, SCHEDULE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { Installation } from "../../mini-apps/core/repositories";
import { buildCallContext, userActor } from "../../shared/testing/call-context";
import {
  type AnyJob,
  type AnySubscriber,
  createJobHarness,
  installation,
  type JobHarness,
  testApp,
} from "../testing/job-harness";
import type { RunRef } from "./use-case-types";

const NOW = new Date("2026-09-28T10:00:00.000Z");
const MINUTE_MS = 60_000;
const WS = "ws-a";
const USERS = { owner: "u-owner", editor: "u-editor", viewer: "u-viewer" };
const EVERY_MEMBER_APPS = [
  installation(WS, "tasks", USERS.owner),
  installation(WS, "vault", USERS.owner),
];
const EVENT = "vault.sealed";

type Ctx = MiniAppContext<HostPermission, HostPermission>;

function recorder() {
  const calls: { ctx: Ctx; input: unknown }[] = [];
  const handle = mock(async (ctx: Ctx, input: unknown) => {
    calls.push({ ctx, input });
  });
  return { calls, handle };
}

function later(minutes: number): Date {
  return new Date(NOW.getTime() + minutes * MINUTE_MS);
}

function as(userId: string) {
  return buildCallContext({ workspaceId: WS, actor: userActor(userId) });
}

interface Setup {
  readonly job: ReturnType<typeof recorder>;
  readonly delivery: ReturnType<typeof recorder>;
  readonly h: JobHarness;
}

function setup(
  options: {
    readonly maxAttempts?: number;
    readonly jobError?: () => Error;
    readonly installations?: readonly Installation[];
    readonly cron?: string;
    readonly limits?: Partial<HostLimits>;
  } = {},
): Setup {
  const job = recorder();
  const delivery = recorder();
  const handleJob = async (ctx: Ctx, input: unknown) => {
    await job.handle(ctx, input);
    const error = options.jobError?.();
    if (error !== undefined) throw error;
  };
  const remind: AnyJob = bindJob(
    { id: "remind", description: "Reminds.", input: z.object({ taskId: z.string() }) },
    handleJob,
  );
  const digest: AnyJob = bindJob(
    {
      id: "digest",
      description: "Sends a digest.",
      input: z.object({}),
      recurring: { cron: options.cron ?? "0 9 * * *", target: "installation" },
    },
    handleJob,
  );
  const onSealed: AnySubscriber = {
    event: EVENT,
    handle: (ctx, event) => delivery.handle(ctx, event),
  };

  const h = createJobHarness({
    now: NOW,
    maxAttempts: options.maxAttempts,
    apps: [
      testApp("tasks", { jobs: [remind, digest], subscribers: [onSealed] }),
      testApp("vault", { jobs: [remind], publishes: [EVENT] }),
    ],
    installations: options.installations ?? [
      installation(WS, "tasks", USERS.owner),
      installation(WS, "vault", USERS.owner, { audience: "owners_only" }),
    ],
    memberships: (["owner", "editor", "viewer"] as const satisfies readonly WorkspaceRole[]).map(
      (role) => ({ workspaceId: WS, userId: USERS[role], role }),
    ),
    limits: options.limits,
  });
  return { job, delivery, h };
}

async function scheduleRemind(h: JobHarness, userId: string, app = "tasks", runAt = NOW) {
  return h.useCases.scheduleJob(as(userId), app, {
    job: "remind",
    runAt,
    input: { taskId: "t-1" },
    key: "remind:t-1",
  });
}

async function executeAll(h: JobHarness, refs: readonly RunRef[] = h.dispatched): Promise<void> {
  for (const ref of refs) await h.runtime.execute(ref);
}

function runAudits(h: JobHarness) {
  return h.audit.events.filter((event) => event.target?.kind === "job_run");
}

async function accessibleFrom(h: JobHarness, bound: number): Promise<ReadonlySet<string>> {
  const input = h.binder.bound[bound];
  if (input === undefined) throw new Error("the handler was never bound");
  return (await h.callerApps.appAccess.forCaller(input.ctx)).accessible;
}

describe("tick", () => {
  test("a due schedule gives one run, however many times the tick runs", async () => {
    const { h } = setup();
    await scheduleRemind(h, USERS.editor);
    await h.runtime.tick(NOW);
    await h.runtime.tick(NOW);
    expect(h.store.allRuns()).toHaveLength(1);
    expect(h.dispatched).toHaveLength(1);
  });

  test("a run that was never dispatched is dispatched again once it is stale", async () => {
    const { h } = setup();
    const [ref] = await h.store.queue.enqueue([
      {
        workspaceId: WS,
        handlerKind: "app_job",
        app: "tasks",
        handler: "remind",
        triggerKind: "host",
        triggerId: "manual-1",
        dueAt: NOW,
        input: { taskId: "t-1" },
        runAsUserId: USERS.editor,
      },
    ]);
    await h.runtime.tick(later(1));
    expect(h.dispatched).toEqual([]);
    await h.runtime.tick(new Date(NOW.getTime() + HOST_LIMITS.jobRunStaleMs + MINUTE_MS));
    expect(h.dispatched.map((sent) => sent.runId)).toEqual([ref?.runId ?? ""]);
  });

  test("a failing phase does not stop the others, and the tick reports it", async () => {
    const broken = { name: "broken_sweep", run: mock(async () => Promise.reject(new Error("x"))) };
    const withSweep = createJobHarness({
      now: NOW,
      apps: [],
      installations: [],
      memberships: [],
      sweeps: [broken],
    });
    await expect(withSweep.runtime.tick(NOW)).rejects.toThrow("broken_sweep");
    expect(broken.run).toHaveBeenCalledTimes(1);
  });
});

describe("recurring jobs", () => {
  test("the tick keeps one schedule per installation, running as the member who granted it", async () => {
    const { h } = setup();
    await h.runtime.tick(NOW);
    await h.runtime.tick(later(1));
    const recurring = h.store.allSchedules().filter((row) => row.kind === "recurring");
    expect(recurring).toHaveLength(1);
    expect(recurring[0]).toMatchObject({
      app: "tasks",
      job: "digest",
      key: "host:recurring:digest",
      cron: "0 9 * * *",
      runAsUserId: USERS.owner,
      input: {},
      status: "active",
    });
    expect(recurring[0]?.nextRunAt.toISOString()).toBe("2026-09-29T09:00:00.000Z");
    const created = h.audit.events.filter((e) => e.action === SCHEDULE_AUDIT_ACTIONS.created);
    expect(created).toHaveLength(1);
    expect(created[0]?.actor.kind).toBe("system");
    expect(created[0]?.source).toBe("job");
  });

  test("a recurring job runs with empty input when due, then waits for its next time", async () => {
    const { h, job } = setup({ cron: "* * * * *" });
    await h.runtime.tick(NOW);
    await h.runtime.tick(later(1));
    await executeAll(h);
    expect(job.calls.map((call) => call.input)).toEqual([{}]);
    const [schedule] = h.store.allSchedules();
    expect(schedule?.nextRunAt.toISOString()).toBe(later(2).toISOString());
  });

  test("an app that is no longer installed has its recurring schedule cancelled", async () => {
    const { h } = setup();
    await h.runtime.tick(NOW);
    h.installs.put(installation(WS, "tasks", USERS.owner, { status: "disabled" }));
    await h.runtime.tick(later(1));
    expect(h.store.allSchedules().map((row) => row.status)).toEqual(["cancelled"]);
    const cancelled = h.audit.events.filter((e) => e.action === SCHEDULE_AUDIT_ACTIONS.cancelled);
    expect(cancelled).toHaveLength(1);
  });

  test("an installation whose schedule cannot be written does not stop the others", async () => {
    const gone = "ws-gone";
    const { h } = setup({
      installations: [
        installation(gone, "tasks", USERS.owner),
        installation(WS, "tasks", USERS.owner),
      ],
    });
    const upsert = h.store.schedules.upsertActive.bind(h.store.schedules);
    spyOn(h.store.schedules, "upsertActive").mockImplementation(async (schedule) => {
      if (schedule.workspaceId === gone) throw new Error("violates foreign key constraint");
      return upsert(schedule);
    });

    await h.runtime.tick(NOW);

    const active = h.store.allSchedules().filter((row) => row.status === "active");
    expect(active.map((row) => [row.workspaceId, row.job])).toEqual([[WS, "digest"]]);
  });

  test("reads one page at a time, and still keeps exactly one schedule per installation", async () => {
    const workspaces = ["ws-1", "ws-2", "ws-3"];
    const { h } = setup({
      installations: workspaces.map((id) => installation(id, "tasks", USERS.owner)),
      limits: { ticksClaimLimit: 1 },
    });
    for (const workspaceId of workspaces) {
      h.membership.add({ workspaceId, userId: USERS.owner, role: "owner" });
    }
    const listRecurring = spyOn(h.store.schedules, "listActiveRecurring");

    await h.runtime.tick(NOW);
    await h.runtime.tick(later(1));

    const active = h.store.allSchedules().filter((row) => row.status === "active");
    expect(active.map((row) => row.workspaceId).sort()).toEqual(workspaces);
    const created = h.audit.events.filter((e) => e.action === SCHEDULE_AUDIT_ACTIONS.created);
    expect(created).toHaveLength(workspaces.length);
    const limitsAsked = listRecurring.mock.calls.map(([query]) => query.limit);
    expect(limitsAsked.length).toBeGreaterThan(workspaces.length);
    expect(new Set(limitsAsked)).toEqual(new Set([1]));
  });

  test("a new grant moves the schedule to the member who granted it", async () => {
    const { h } = setup();
    await h.runtime.tick(NOW);
    h.installs.put(installation(WS, "tasks", USERS.editor));
    await h.runtime.tick(later(1));
    const active = h.store.allSchedules().filter((row) => row.status === "active");
    expect(active.map((row) => row.runAsUserId)).toEqual([USERS.editor]);
    expect(h.audit.events.map((e) => e.action)).toContain(SCHEDULE_AUDIT_ACTIONS.replaced);
  });
});

describe("lost runs", () => {
  test("a run whose instance went quiet is sent again, then failed as lost at the cap", async () => {
    const { h } = setup();
    await scheduleRemind(h, USERS.owner);
    await h.runtime.tick(NOW);
    const [sent] = h.dispatched;
    if (sent === undefined) throw new Error("nothing dispatched");

    let at = NOW;
    for (let recovery = 1; recovery <= HOST_LIMITS.jobRunRecoveries; recovery++) {
      at = new Date(at.getTime() + HOST_LIMITS.jobRunLostMs + MINUTE_MS);
      await h.runtime.tick(at);
      expect(h.dispatched.at(-1)).toEqual({ ...sent, recovery });
    }
    at = new Date(at.getTime() + HOST_LIMITS.jobRunLostMs + MINUTE_MS);
    await h.runtime.tick(at);

    expect(h.store.allRuns()[0]).toMatchObject({ status: "failed", lastErrorCode: "lost" });
    expect(runAudits(h)).toMatchObject([{ action: "job_run.failed", reason: "lost" }]);
    const dispatchedBefore = h.dispatched.length;
    await h.runtime.tick(new Date(at.getTime() + HOST_LIMITS.jobRunLostMs + MINUTE_MS));
    expect(h.dispatched).toHaveLength(dispatchedBefore);
  });

  test("a run still inside its retry window is left alone", async () => {
    const { h } = setup();
    await scheduleRemind(h, USERS.owner);
    await h.runtime.tick(NOW);
    const sent = h.dispatched.length;
    await h.runtime.tick(new Date(NOW.getTime() + HOST_LIMITS.jobRunLostMs - MINUTE_MS));
    expect(h.dispatched).toHaveLength(sent);
    expect(h.store.allRuns()[0]?.recoveries).toBe(0);
  });
});

describe("recurring jobs and their granter", () => {
  test.each([
    ["left the workspace", (h: JobHarness) => h.membership.remove(WS, USERS.owner)],
    [
      "can no longer write",
      (h: JobHarness) => h.membership.add({ workspaceId: WS, userId: USERS.owner, role: "viewer" }),
    ],
  ])("a granter who %s has the recurring schedule cancelled, audited", async (_why, change) => {
    const { h } = setup();
    await h.runtime.tick(NOW);
    change(h);
    await h.runtime.tick(later(1));

    const recurring = h.store.allSchedules().filter((row) => row.kind === "recurring");
    expect(recurring.map((row) => row.status)).toEqual(["cancelled"]);
    const cancelled = h.audit.events.filter((e) => e.action === SCHEDULE_AUDIT_ACTIONS.cancelled);
    expect(cancelled).toHaveLength(1);
  });
});

describe("execute", () => {
  test("a job runs as its member, as a job, and its run is audited", async () => {
    const { h, job } = setup();
    await scheduleRemind(h, USERS.editor);
    await h.runtime.tick(NOW);
    await executeAll(h);

    expect(job.calls).toHaveLength(1);
    const [call] = job.calls;
    expect(call?.input).toEqual({ taskId: "t-1" });
    expect(call?.ctx.actor.kind).toBe("job");
    expect(call?.ctx.actor.userId).toBe(USERS.editor);
    expect(call?.ctx.source).toBe("job");
    expect(call?.ctx.role).toBe("editor");

    const [run] = h.store.allRuns();
    expect(run).toMatchObject({ status: "succeeded", attempts: 1, lastErrorCode: null });
    const [audit] = runAudits(h);
    expect(audit).toMatchObject({
      action: JOB_RUN_AUDIT_ACTIONS.succeeded,
      result: "success",
      source: "job",
      app: "tasks",
      workspaceId: WS,
      target: { kind: "job_run", id: run?.id },
    });
    expect(audit?.actor).toMatchObject({ kind: "job", userId: USERS.editor });
  });

  test("executing a finished run again does nothing", async () => {
    const { h, job } = setup();
    await scheduleRemind(h, USERS.editor);
    await h.runtime.tick(NOW);
    await executeAll(h);
    await executeAll(h);
    expect(job.calls).toHaveLength(1);
    expect(runAudits(h)).toHaveLength(1);
  });

  test("a member who left is skipped, and the skip is audited", async () => {
    const { h, job } = setup();
    await scheduleRemind(h, USERS.editor);
    h.membership.remove(WS, USERS.editor);
    await h.runtime.tick(NOW);
    await executeAll(h);

    expect(job.calls).toEqual([]);
    expect(h.store.allRuns()[0]).toMatchObject({ status: "skipped", lastErrorCode: "member_left" });
    expect(runAudits(h)[0]).toMatchObject({
      action: JOB_RUN_AUDIT_ACTIONS.skipped,
      result: "failure",
      reason: "member_left",
    });
  });

  test("a member demoted to viewer is skipped: a job always writes", async () => {
    const { h, job } = setup();
    await scheduleRemind(h, USERS.editor);
    h.membership.add({ workspaceId: WS, userId: USERS.editor, role: "viewer" });
    await h.runtime.tick(NOW);
    await executeAll(h);
    expect(job.calls).toEqual([]);
    expect(h.store.allRuns()[0]?.lastErrorCode).toBe("role_too_low");
  });

  test("a disabled app is skipped", async () => {
    const { h, job } = setup();
    await scheduleRemind(h, USERS.editor);
    h.installs.put(installation(WS, "tasks", USERS.owner, { status: "disabled" }));
    await h.runtime.tick(NOW);
    await executeAll(h);
    expect(job.calls).toEqual([]);
    expect(h.store.allRuns()[0]?.lastErrorCode).toBe("app_unavailable");
  });

  test("input that no longer fits the job's schema fails without a retry", async () => {
    const { h, job } = setup({ maxAttempts: 6 });
    await h.store.queue.enqueue([
      {
        workspaceId: WS,
        handlerKind: "app_job",
        app: "tasks",
        handler: "remind",
        triggerKind: "host",
        triggerId: "manual-1",
        dueAt: NOW,
        input: { taskId: 42 },
        runAsUserId: USERS.editor,
      },
    ]);
    const [run] = h.store.allRuns();
    if (run === undefined) throw new Error("no run");
    await h.runtime.execute({ workspaceId: WS, runId: run.id });
    expect(job.calls).toEqual([]);
    expect(h.store.allRuns()[0]).toMatchObject({
      status: "failed",
      lastErrorCode: "invalid_input",
      attempts: 1,
    });
  });

  test("a permanent error is recorded as failed at once and never retried", async () => {
    const { h, job } = setup({ maxAttempts: 6, jobError: () => new NotFoundError() });
    await scheduleRemind(h, USERS.editor);
    await h.runtime.tick(NOW);
    await executeAll(h);
    expect(job.calls).toHaveLength(1);
    expect(h.store.allRuns()[0]).toMatchObject({
      status: "failed",
      lastErrorCode: "not_found",
      attempts: 1,
    });
    expect(runAudits(h)[0]).toMatchObject({ result: "failure", reason: "not_found" });
  });

  test("a transient error is rethrown for a retry until the last attempt, then recorded", async () => {
    const maxAttempts = 3;
    const { h, job } = setup({ maxAttempts, jobError: () => new Error("database went away") });
    await scheduleRemind(h, USERS.editor);
    await h.runtime.tick(NOW);
    const [ref] = h.dispatched;
    if (ref === undefined) throw new Error("nothing dispatched");

    for (let attempt = 1; attempt < maxAttempts; attempt += 1) {
      await expect(h.runtime.execute(ref)).rejects.toThrow("database went away");
      expect(h.store.allRuns()[0]).toMatchObject({ status: "running", attempts: attempt });
    }
    await h.runtime.execute(ref);
    expect(job.calls).toHaveLength(maxAttempts);
    expect(h.store.allRuns()[0]).toMatchObject({
      status: "failed",
      lastErrorCode: "retries_exhausted",
      attempts: maxAttempts,
    });
    expect(runAudits(h)).toHaveLength(1);
  });

  test("a rate limit is transient too", async () => {
    const { h } = setup({ maxAttempts: 2, jobError: () => new RateLimitedError(1_000) });
    await scheduleRemind(h, USERS.editor);
    await h.runtime.tick(NOW);
    const [ref] = h.dispatched;
    if (ref === undefined) throw new Error("nothing dispatched");
    await expect(h.runtime.execute(ref)).rejects.toBeInstanceOf(RateLimitedError);
  });
});

describe("role clamp", () => {
  test("an owner's job for an app every member sees acts as an editor and cannot open owners-only apps", async () => {
    const { h, job } = setup();
    await scheduleRemind(h, USERS.owner);
    await h.runtime.tick(NOW);
    await executeAll(h);

    expect(job.calls[0]?.ctx.role).toBe("editor");
    const accessible = await accessibleFrom(h, 0);
    expect(accessible.has("tasks")).toBe(true);
    expect(accessible.has("vault")).toBe(false);
  });

  test("an owner's job for an owners-only app keeps the owner's reach", async () => {
    const { h, job } = setup();
    await scheduleRemind(h, USERS.owner, "vault");
    await h.runtime.tick(NOW);
    await executeAll(h);

    expect(job.calls[0]?.ctx.role).toBe("owner");
    const accessible = await accessibleFrom(h, 0);
    expect(accessible.has("vault")).toBe(true);
  });

  test("an every-member app's event reaches an every-member subscriber as an editor", async () => {
    const { h, delivery } = setup({ installations: EVERY_MEMBER_APPS });
    const { eventId } = await h.useCases.publishEvent(as(USERS.owner), "vault", {
      name: EVENT,
      subject: { kind: "secret", id: "s-1" },
      data: { sealed: true },
    });
    await executeAll(h);

    expect(delivery.calls).toHaveLength(1);
    expect(delivery.calls[0]?.input).toMatchObject({
      id: eventId,
      name: EVENT,
      app: "vault",
      occurredAt: NOW.toISOString(),
      subject: { app: "vault", kind: "secret", id: "s-1" },
      data: { sealed: true },
    });
    expect(delivery.calls[0]?.ctx.role).toBe("editor");
  });

  test("an owners-only app's event is never queued for an every-member subscriber", async () => {
    const { h, delivery } = setup();
    await h.useCases.publishEvent(as(USERS.owner), "vault", {
      name: EVENT,
      data: { sealed: true },
    });
    await executeAll(h);

    expect(h.store.allRuns()).toEqual([]);
    expect(delivery.calls).toEqual([]);
  });

  test("a subscriber widened after the event was published is skipped at delivery", async () => {
    const ownersOnlyTasks = installation(WS, "tasks", USERS.owner, { audience: "owners_only" });
    const vault = installation(WS, "vault", USERS.owner, { audience: "owners_only" });
    const { h, delivery } = setup({ installations: [ownersOnlyTasks, vault] });
    await h.useCases.publishEvent(as(USERS.owner), "vault", {
      name: EVENT,
      data: { sealed: true },
    });
    h.installs.put({ ...ownersOnlyTasks, audience: "all_members" });
    await executeAll(h);

    expect(delivery.calls).toEqual([]);
    expect(h.store.allRuns()[0]).toMatchObject({
      status: "skipped",
      lastErrorCode: "audience_wider",
    });
  });
});

describe("deliveries and platform runs", () => {
  test("a delivery whose event is gone is skipped", async () => {
    const { h, delivery } = setup({ installations: EVERY_MEMBER_APPS });
    await h.useCases.publishEvent(as(USERS.owner), "vault", { name: EVENT, data: {} });
    await h.store.events.prune(later(1), HOST_LIMITS.ticksClaimLimit);
    await executeAll(h);
    expect(delivery.calls).toEqual([]);
    expect(h.store.allRuns()[0]?.lastErrorCode).toBe("event_missing");
  });

  test("a platform run calls its handler and is audited as the host", async () => {
    const deliver = mock(async () => ({ status: "succeeded" as const, errorCode: null }));
    const h = createJobHarness({
      now: NOW,
      apps: [],
      installations: [],
      memberships: [],
      platform: { "notify.deliver": deliver },
    });
    const [ref] = await h.store.queue.enqueue([
      {
        workspaceId: WS,
        handlerKind: "platform",
        handler: "notify.deliver",
        triggerKind: "host",
        triggerId: "n-1",
        dueAt: NOW,
        input: { notificationId: "n-1" },
      },
    ]);
    if (ref === undefined) throw new Error("no run");
    await h.runtime.execute(ref);

    expect(deliver).toHaveBeenCalledWith({
      workspaceId: WS,
      runId: ref.runId,
      triggerId: "n-1",
      input: { notificationId: "n-1" },
      attempt: 1,
    });
    expect(runAudits(h)[0]).toMatchObject({ app: "platform", result: "success" });
    expect(runAudits(h)[0]?.actor).toMatchObject({ kind: "system", userId: null });
  });

  test("runs and events past retention are pruned on the hour", async () => {
    const { h } = setup({ installations: EVERY_MEMBER_APPS });
    await h.useCases.publishEvent(as(USERS.owner), "vault", { name: EVENT, data: {} });
    const retention = HOST_LIMITS.jobRunRetentionDays * 86_400_000;
    const past = new Date(NOW.getTime() + retention + 3_600_000);
    const offTheHour = new Date(past.getTime() - (past.getTime() % 3_600_000) + MINUTE_MS);
    await h.runtime.tick(offTheHour);
    expect(h.store.allRuns()).toHaveLength(1);
    await h.runtime.tick(new Date(offTheHour.getTime() + 59 * MINUTE_MS));
    expect(h.store.allRuns()).toEqual([]);
  });

  test("pruning deletes in batches until nothing past retention is left", async () => {
    const { h } = setup({ installations: EVERY_MEMBER_APPS, limits: { ticksClaimLimit: 1 } });
    for (let index = 0; index < 3; index++) {
      await h.useCases.publishEvent(as(USERS.owner), "vault", { name: EVENT, data: {} });
    }
    const pruneRuns = spyOn(h.store.runs, "prune");
    const retention = HOST_LIMITS.jobRunRetentionDays * 86_400_000;
    const onTheHour = new Date(NOW.getTime() + retention + 3_600_000);
    onTheHour.setUTCMinutes(0, 0, 0);

    await h.runtime.tick(onTheHour);

    expect(h.store.allRuns()).toEqual([]);
    expect(pruneRuns.mock.calls.map(([, limit]) => limit)).toEqual([1, 1, 1, 1]);
    expect(await Promise.all(pruneRuns.mock.results.map((result) => result.value))).toEqual([
      1, 1, 1, 0,
    ]);
  });
});
