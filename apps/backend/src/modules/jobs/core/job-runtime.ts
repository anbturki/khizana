import type { KeysetCursor } from "@anbase/db";
import { ForbiddenError, NotFoundError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import { type DeliveredEvent, RECURRING_JOB_INPUT } from "@khizana/host-sdk";
import {
  ACCESS_MIN_ROLE,
  type FinishedRunStatus,
  type HostLimits,
  PLATFORM_APP,
  PLATFORM_JOBS,
  type PlatformJob,
  type ScheduleKind,
} from "@khizana/shared/host";
import { JOB_RUN_AUDIT_ACTIONS, SCHEDULE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditEvent, AuditPort } from "../../audit/core/audit-port";
import { AUDIT_RESULT, changed, runAudited } from "../../audit/core/run-audited";
import type { MiniAppCatalog } from "../../mini-apps/core/catalog-port";
import { effectiveStatus } from "../../mini-apps/core/grant";
import {
  type CallableJob,
  HANDLER_OUTCOMES,
  HANDLER_SKIP_REASONS,
  type HandlerResult,
  type HandlerUseCases,
} from "../../mini-apps/core/handler-use-cases";
import type { Installation } from "../../mini-apps/core/repositories";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import type { InstalledAppsPort } from "./installed-apps";
import {
  JOB_SOURCE,
  jobActor,
  jobCallContext,
  platformActor,
  schedulerCall,
} from "./job-principal";
import {
  APP_RUN_HANDLER,
  DAY_MS,
  JOB_RUN_TARGET_KIND,
  permanentErrorCode,
  RUN_ERROR_CODES,
  recurringKey,
  refOf,
  SCHEDULE_TARGET_KIND,
  scheduleAction,
} from "./job-rules";
import type {
  EventRepository,
  EventRow,
  JobRunRow,
  JobStoreReads,
  JobTxScope,
  ScanPage,
  ScanQuery,
  ScheduleRow,
} from "./job-store";
import type { Recurrence } from "./recurrence";
import type {
  JobRuntime,
  PlatformJobHandlers,
  RunDispatcher,
  RunOutcome,
  RunRef,
} from "./use-case-types";

/** Extra upkeep the tick runs every minute, such as a file sweep; each must be idempotent. */
export interface TickSweep {
  readonly name: string;
  run(now: Date): Promise<void>;
}

export interface JobRuntimeDeps {
  readonly catalog: MiniAppCatalog;
  readonly installed: InstalledAppsPort;
  readonly handlers: Pick<HandlerUseCases, "invokeJob" | "deliverEvent">;
  readonly platform: PlatformJobHandlers;
  readonly reads: JobStoreReads;
  readonly uow: UnitOfWork<JobTxScope>;
  readonly failureSink: AuditPort;
  readonly dispatcher: RunDispatcher;
  readonly recurrence: Recurrence;
  readonly clock: () => Date;
  readonly logger: Logger;
  /** A recurring job runs as the member who granted the app, while they can still write. */
  readonly membership: MembershipPort;
  readonly limits: Pick<
    HostLimits,
    | "ticksClaimLimit"
    | "jobRunStaleMs"
    | "jobRunLostMs"
    | "jobRunRecoveries"
    | "jobRunRetentionDays"
  >;
  /** How many times the durable runtime tries a run; the last failed attempt is recorded, not rethrown. */
  readonly maxAttempts: number;
  readonly sweeps?: readonly TickSweep[];
}

interface RecurringSpec {
  readonly app: string;
  readonly job: string;
  readonly key: string;
  readonly cron: string;
}

type RecurringTarget = Pick<WantedSchedule, "workspaceId" | "app" | "job">;

type Prunable = Pick<EventRepository, "prune">;

interface WantedSchedule extends RecurringSpec {
  readonly workspaceId: string;
  readonly runAsUserId: string;
}

const RECURRING = "recurring" satisfies ScheduleKind;
const GRANTER_MIN_ROLE = ACCESS_MIN_ROLE.write;
const INSTALLED = "installed" satisfies Installation["status"];
const PRUNE_MINUTE = 0;
const TICK_REQUEST_PREFIX = "tick:";

const RUN_SUCCEEDED = "succeeded" satisfies FinishedRunStatus;
const RUN_FAILED = "failed" satisfies FinishedRunStatus;
const RUN_SKIPPED = "skipped" satisfies FinishedRunStatus;
const SUCCEEDED: RunOutcome = { status: RUN_SUCCEEDED, errorCode: null };

function failed(errorCode: string): RunOutcome {
  return { status: RUN_FAILED, errorCode };
}

function skipped(errorCode: string): RunOutcome {
  return { status: RUN_SKIPPED, errorCode };
}

function outcomeOf(result: HandlerResult): RunOutcome {
  switch (result.outcome) {
    case HANDLER_OUTCOMES.ran:
      return SUCCEEDED;
    case HANDLER_OUTCOMES.skipped:
      return skipped(result.reason);
    case HANDLER_OUTCOMES.rejected:
      return failed(result.reason);
  }
}

function platformJobOf(handler: string): PlatformJob | undefined {
  return PLATFORM_JOBS.find((job) => job === handler);
}

function toDelivered(event: EventRow): DeliveredEvent {
  return {
    id: event.id,
    name: event.name,
    app: event.app,
    occurredAt: event.occurredAt.toISOString(),
    subject: event.subject,
    data: event.data,
  };
}

function wantedKey(schedule: Pick<WantedSchedule, "workspaceId" | "app" | "key">): string {
  return JSON.stringify([schedule.workspaceId, schedule.app, schedule.key]);
}

function drifted(row: ScheduleRow, wanted: WantedSchedule): boolean {
  const sameCron = row.cron === wanted.cron;
  return !sameCron || row.runAsUserId !== wanted.runAsUserId || row.job !== wanted.job;
}

/** Runs claimed work for the durable runtime; nothing here is reachable by a caller. */
export function createJobRuntime(deps: JobRuntimeDeps): JobRuntime {
  const { reads, recurrence, clock, logger, limits } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock };

  function recurringSpecs(): readonly RecurringSpec[] {
    const specs: RecurringSpec[] = [];
    for (const miniApp of deps.catalog.list()) {
      const jobs: readonly CallableJob[] = miniApp.jobs ?? [];
      for (const job of jobs) {
        const recurring = job.spec.recurring;
        if (recurring === undefined) continue;
        const app = miniApp.manifest.id;
        if (!recurrence.valid(recurring.cron)) {
          logger.warn(
            { app, job: job.spec.id },
            "recurring job has an invalid cron; not scheduled",
          );
          continue;
        }
        specs.push({ app, job: job.spec.id, key: recurringKey(job.spec.id), cron: recurring.cron });
      }
    }
    return specs;
  }
  const specs = recurringSpecs();

  // Each read is one bounded page; a whole scan still visits every row once.
  async function* scanAll<T>(read: (query: ScanQuery) => Promise<ScanPage<T>>): AsyncGenerator<T> {
    let after: KeysetCursor<string> | null = null;
    do {
      const page: ScanPage<T> = await read({ after, limit: limits.ticksClaimLimit });
      yield* page.items;
      after = page.next;
    } while (after !== null);
  }

  function wantedFor(installation: Installation): readonly WantedSchedule[] {
    const miniApp = deps.catalog.get(installation.app);
    if (miniApp === null) return [];
    const status = effectiveStatus(installation, miniApp.manifest.permissions.required);
    if (status !== INSTALLED) return [];
    return specs
      .filter((spec) => spec.app === installation.app)
      .map((spec) => ({
        ...spec,
        workspaceId: installation.workspaceId,
        runAsUserId: installation.grantedBy,
      }));
  }

  async function granterCanWrite(installation: Installation): Promise<boolean> {
    const { workspaceId, grantedBy: userId } = installation;
    try {
      await deps.membership.require({ workspaceId, userId, minRole: GRANTER_MIN_ROLE });
      return true;
    } catch (error) {
      if (error instanceof NotFoundError || error instanceof ForbiddenError) return false;
      throw error;
    }
  }

  /** A granter who left or can no longer write gets no schedule, so theirs is cancelled. */
  async function wantedSchedules(): Promise<Map<string, WantedSchedule>> {
    const apps = [...new Set(specs.map((spec) => spec.app))];
    const wanted = new Map<string, WantedSchedule>();
    if (!apps.length) return wanted;
    const installations = scanAll((query) => deps.installed.listInstalled(apps, query));
    for await (const installation of installations) {
      const schedules = wantedFor(installation);
      if (!schedules.length || !(await granterCanWrite(installation))) continue;
      for (const schedule of schedules) wanted.set(wantedKey(schedule), schedule);
    }
    return wanted;
  }

  function writeRecurring(now: Date, wanted: WantedSchedule, current: ScheduleRow | null) {
    const keepTime = current !== null && current.cron === wanted.cron;
    const nextRunAt = keepTime ? current.nextRunAt : recurrence.next(wanted.cron, now);
    if (nextRunAt === null) return Promise.resolve();
    const call = schedulerCall(wanted.workspaceId, `${TICK_REQUEST_PREFIX}${now.toISOString()}`);
    return runAudited(auditDeps, call, {
      action: SCHEDULE_AUDIT_ACTIONS.created,
      app: wanted.app,
      target: null,
      run: async (scope) => {
        const { row, replaced } = await scope.schedules.upsertActive({
          workspaceId: wanted.workspaceId,
          app: wanted.app,
          job: wanted.job,
          key: wanted.key,
          kind: RECURRING,
          nextRunAt,
          cron: wanted.cron,
          input: RECURRING_JOB_INPUT,
          runAsUserId: wanted.runAsUserId,
          createdBy: call.actor.id,
        });
        return changed(null, {
          action: scheduleAction(replaced),
          target: { kind: SCHEDULE_TARGET_KIND, id: row.id },
          summary: { job: row.job, cron: wanted.cron, runAsUserId: wanted.runAsUserId },
        });
      },
    });
  }

  function cancelRecurring(now: Date, row: ScheduleRow) {
    const call = schedulerCall(row.workspaceId, `${TICK_REQUEST_PREFIX}${now.toISOString()}`);
    return runAudited(auditDeps, call, {
      action: SCHEDULE_AUDIT_ACTIONS.cancelled,
      app: row.app,
      target: { kind: SCHEDULE_TARGET_KIND, id: row.id },
      run: async (scope) => {
        await scope.schedules.cancel(row.workspaceId, row.app, row.key);
        return changed(null, { summary: { job: row.job, key: row.key } });
      },
    });
  }

  // The one cross-workspace write: an installation whose workspace is gone, or whose row is
  // otherwise refused, is logged and passed over so every other workspace still gets its schedules.
  async function isolated(schedule: RecurringTarget, work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (error) {
      const { workspaceId, app, job } = schedule;
      logger.error({ err: error, workspaceId, app, job }, "recurring schedule not reconciled");
    }
  }

  /** Keeps one active schedule per installation and recurring job, and nothing else. */
  async function reconcileRecurring(now: Date): Promise<void> {
    const wanted = await wantedSchedules();
    const current = scanAll((query) => reads.schedules.listActiveRecurring(query));
    for await (const row of current) {
      const key = wantedKey(row);
      const match = wanted.get(key);
      wanted.delete(key);
      if (match === undefined) await isolated(row, () => cancelRecurring(now, row));
      else if (drifted(row, match)) await isolated(match, () => writeRecurring(now, match, row));
    }
    for (const missing of wanted.values()) {
      await isolated(missing, () => writeRecurring(now, missing, null));
    }
  }

  async function dispatch(runs: readonly JobRunRow[]): Promise<void> {
    if (runs.length) await deps.dispatcher.dispatch(runs.map(refOf));
  }

  async function claimDue(now: Date): Promise<void> {
    const next = (row: ScheduleRow) => (row.cron === null ? null : recurrence.next(row.cron, now));
    const created = await deps.uow.run((scope) =>
      scope.schedules.claimDue(now, limits.ticksClaimLimit, next),
    );
    await dispatch(created);
  }

  // No durable adapter can say whether an instance still lives, so a run quiet past every retry
  // the runtime could still make is sent again under a new instance id, a few times, then failed.
  async function recoverLost(now: Date): Promise<void> {
    const olderThan = new Date(now.getTime() - limits.jobRunLostMs);
    const quiet = await reads.runs.listLost(olderThan, limits.ticksClaimLimit);
    const resend: RunRef[] = [];
    for (const run of quiet) {
      if (run.recoveries >= limits.jobRunRecoveries) {
        await finishRun(run, failed(RUN_ERROR_CODES.lost), now);
        continue;
      }
      const recovery = await reads.runs.markRecovered(run.workspaceId, run.id, now);
      if (recovery !== null) resend.push({ ...refOf(run), recovery });
    }
    if (resend.length) await deps.dispatcher.dispatch(resend);
  }

  async function redispatchStale(now: Date): Promise<void> {
    const olderThan = new Date(now.getTime() - limits.jobRunStaleMs);
    await dispatch(await reads.runs.listUndispatched(olderThan, limits.ticksClaimLimit));
  }

  async function pruneInBatches(table: Prunable, before: Date): Promise<number> {
    const batch = limits.ticksClaimLimit;
    let total = 0;
    let deleted = 0;
    do {
      deleted = await table.prune(before, batch);
      total += deleted;
    } while (deleted === batch);
    return total;
  }

  async function pruneHourly(now: Date): Promise<void> {
    if (now.getUTCMinutes() !== PRUNE_MINUTE) return;
    const before = new Date(now.getTime() - limits.jobRunRetentionDays * DAY_MS);
    const runs = await pruneInBatches(reads.runs, before);
    const events = await pruneInBatches(reads.events, before);
    logger.info({ runs, events }, "pruned job runs and events past retention");
  }

  async function tick(now: Date): Promise<void> {
    const phases: readonly TickSweep[] = [
      { name: "reconcile_recurring", run: reconcileRecurring },
      { name: "claim_due", run: claimDue },
      { name: "redispatch_stale", run: redispatchStale },
      { name: "recover_lost", run: recoverLost },
      ...(deps.sweeps ?? []),
      { name: "prune", run: pruneHourly },
    ];
    const failedPhases: string[] = [];
    for (const phase of phases) {
      try {
        await phase.run(now);
      } catch (error) {
        logger.error({ err: error, phase: phase.name }, "tick phase failed");
        failedPhases.push(phase.name);
      }
    }
    if (failedPhases.length) throw new Error(`tick phases failed: ${failedPhases.join(", ")}`);
  }

  async function performPlatform(run: JobRunRow): Promise<RunOutcome> {
    const job = platformJobOf(run.handler);
    if (job === undefined) return failed(HANDLER_SKIP_REASONS.handlerMissing);
    return deps.platform[job]({
      workspaceId: run.workspaceId,
      runId: run.id,
      triggerId: run.triggerId,
      input: run.input,
      attempt: run.attempts,
    });
  }

  async function performJob(run: JobRunRow, userId: string): Promise<RunOutcome> {
    const ctx = jobCallContext(run, userId);
    const input = { app: run.app, job: run.handler, input: run.input };
    return outcomeOf(await deps.handlers.invokeJob(ctx, input));
  }

  async function performDelivery(run: JobRunRow, userId: string): Promise<RunOutcome> {
    const event = await reads.events.find(run.workspaceId, run.triggerId);
    if (event === null) return skipped(RUN_ERROR_CODES.eventMissing);
    const ctx = jobCallContext(run, userId, event.hops + 1);
    const input = {
      app: run.app,
      event: toDelivered(event),
      publisherAudience: event.publisherAudience,
    };
    return outcomeOf(await deps.handlers.deliverEvent(ctx, input));
  }

  function perform(run: JobRunRow): Promise<RunOutcome> {
    if (run.handlerKind === PLATFORM_APP) return performPlatform(run);
    const userId = run.runAsUserId;
    if (userId === null) return Promise.resolve(skipped(HANDLER_SKIP_REASONS.memberLeft));
    switch (run.handlerKind) {
      case APP_RUN_HANDLER.job:
        return performJob(run, userId);
      case APP_RUN_HANDLER.subscriber:
        return performDelivery(run, userId);
    }
  }

  /** Throws only to ask the durable runtime for another attempt. */
  async function attempt(run: JobRunRow): Promise<RunOutcome> {
    const fields = { runId: run.id, app: run.app, handler: run.handler, attempt: run.attempts };
    try {
      return await perform(run);
    } catch (error) {
      const code = permanentErrorCode(error);
      if (code !== null) {
        logger.warn({ ...fields, code }, "job run failed");
        return failed(code);
      }
      if (run.attempts < deps.maxAttempts) {
        logger.warn({ ...fields, err: error }, "job run attempt failed; it will be retried");
        throw error;
      }
      logger.error({ ...fields, err: error }, "job run failed on its last attempt");
      return failed(RUN_ERROR_CODES.retriesExhausted);
    }
  }

  function finishedEvent(run: JobRunRow, outcome: RunOutcome, at: Date): AuditEvent {
    const userId = run.runAsUserId;
    const actor = userId === null ? platformActor(run) : jobActor(run, userId);
    const succeeded = outcome.status === RUN_SUCCEEDED;
    return {
      workspaceId: run.workspaceId,
      actor,
      action: JOB_RUN_AUDIT_ACTIONS[outcome.status],
      app: run.app,
      target: { kind: JOB_RUN_TARGET_KIND, id: run.id },
      result: succeeded ? AUDIT_RESULT.success : AUDIT_RESULT.failure,
      reason: outcome.errorCode,
      source: JOB_SOURCE,
      requestId: run.id,
      occurredAt: at,
      summary: { handlerKind: run.handlerKind, handler: run.handler, attempts: run.attempts },
    };
  }

  async function finishRun(run: JobRunRow, outcome: RunOutcome, at: Date): Promise<void> {
    await deps.uow.run(async (scope) => {
      const finished = await scope.runs.finish(run.workspaceId, run.id, outcome, at);
      if (finished) await scope.audit.append(finishedEvent(run, outcome, at));
    });
  }

  async function execute(ref: RunRef): Promise<void> {
    const run = await reads.runs.begin(ref.workspaceId, ref.runId, clock());
    if (run === null) return;
    const outcome = await attempt(run);
    await finishRun(run, outcome, clock());
  }

  return { tick, execute };
}
