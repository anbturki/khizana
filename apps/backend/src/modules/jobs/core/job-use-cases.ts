import type { KeysetCursorCodec, KeysetPage } from "@anbase/db";
import {
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnprocessableError,
  type ValidationIssue,
} from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import type { RateLimiterPort } from "@anbase/rate-limit";
import type { PublishEventInput, ScheduleJobInput, ScheduleView } from "@khizana/host-sdk";
import {
  ACCESS_MIN_ROLE,
  type EffectiveStatus,
  type HostLimits,
  type MiniAppAudience,
  PLATFORM_APP,
  type ScheduleKind,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { SCHEDULE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import { audienceWithin } from "../../mini-apps/core/access";
import type { CallerApp, CallerApps, CallerAppsReader } from "../../mini-apps/core/caller-apps";
import type { CallableJob } from "../../mini-apps/core/handler-use-cases";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import { toValidationIssues } from "../../shared/validation-issues";
import { meetsRole } from "../../workspaces/core/membership-port";
import {
  APP_RUN_HANDLER,
  DAY_MS,
  isHostKey,
  NO_RUN_INPUT,
  SCHEDULE_KEY_MAX_CHARS,
  SCHEDULE_TARGET_KIND,
  scheduleAction,
  toScheduleView,
} from "./job-rules";
import {
  type JobRunRow,
  type JobStoreReads,
  type JobTxScope,
  type ScheduleRow,
  toEventActor,
} from "./job-store";
import type {
  JobRunListQuery,
  JobRunView,
  JobUseCases,
  NewAppRun,
  RunDispatcher,
  RunRef,
  ScheduleListing,
  ScheduleListQuery,
} from "./use-case-types";

/** The window `rateLimiter` must count `eventsPerAppPerHour` publishes in. */
export const EVENT_RATE_WINDOW_MS = 3_600_000;

export interface JobUseCaseDeps {
  readonly callerApps: CallerAppsReader;
  readonly reads: JobStoreReads;
  readonly uow: UnitOfWork<JobTxScope>;
  readonly failureSink: AuditPort;
  readonly dispatcher: RunDispatcher;
  /** Keyed per workspace and app; allows `eventsPerAppPerHour` per `EVENT_RATE_WINDOW_MS`. */
  readonly rateLimiter: RateLimiterPort;
  readonly cursors: Pick<KeysetCursorCodec, "decode">;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly limits: Pick<
    HostLimits,
    | "eventNameChars"
    | "eventDataBytes"
    | "eventChainMaxHops"
    | "scheduleMaxAheadDays"
    | "schedulesPerWorkspace"
    | "schedulesPageSize"
    | "schedulesMaxPageSize"
    | "jobRunsPageSize"
    | "jobRunsMaxPageSize"
  >;
}

const WRITER: WorkspaceRole = ACCESS_MIN_ROLE.write;
const OWNER: WorkspaceRole = "owner";
const INSTALLED = "installed" satisfies EffectiveStatus;
const ONCE = "once" satisfies ScheduleKind;
const EVENT_TRIGGER = "event" satisfies NewAppRun["triggerKind"];
const PUBLISH_RATE_KEY_PREFIX = "events";
const RATE_KEY_SEPARATOR = ":";
const WRITERS_ONLY = "Only editors and owners can schedule work or publish events.";
const OWNERS_ONLY = "Only workspace owners can see job runs.";

function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

function underPath(prefix: string, issues: readonly ValidationIssue[]): ValidationIssue[] {
  return issues.map((issue) => ({
    ...issue,
    path: [prefix, issue.path].filter((part) => part !== "").join("."),
  }));
}

function requireWriter(role: WorkspaceRole): void {
  if (!meetsRole(role, WRITER)) throw new ForbiddenError(WRITERS_ONLY);
}

function checkKey(key: string): void {
  if (key === "" || key.length > SCHEDULE_KEY_MAX_CHARS) {
    throw invalid("key", `A key is 1 to ${SCHEDULE_KEY_MAX_CHARS} characters.`);
  }
  if (isHostKey(key)) throw invalid("key", "This key is reserved.");
}

function pageLimit(requested: number | undefined, fallback: number, max: number): number {
  return Math.min(Math.max(Math.trunc(requested ?? fallback), 1), max);
}

function accessibleApps(loaded: CallerApps): readonly string[] {
  return loaded.apps.filter((app) => app.accessible).map((app) => app.installation.app);
}

/** An app filter the caller cannot open is not found, like any id outside their reach. */
function filterApps(visible: readonly string[], app: string | undefined): readonly string[] {
  if (app === undefined) return visible;
  if (!visible.includes(app)) throw new NotFoundError();
  return [app];
}

function emptyPage<T>(): KeysetPage<T> {
  return { items: [], hasMore: false, nextCursor: null };
}

function toListing(row: ScheduleRow): ScheduleListing {
  return { ...toScheduleView(row), app: row.app, kind: row.kind, cron: row.cron };
}

function toRunView(row: JobRunRow): JobRunView {
  return {
    id: row.id,
    app: row.app,
    handlerKind: row.handlerKind,
    handler: row.handler,
    triggerKind: row.triggerKind,
    status: row.status,
    attempts: row.attempts,
    lastErrorCode: row.lastErrorCode,
    dueAt: row.dueAt,
    finishedAt: row.finishedAt,
    createdAt: row.createdAt,
  };
}

function hopsOf(ctx: CallContext): number {
  return ctx.eventHops ?? 0;
}

function byteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/** Schedules, event publishing and run listings for every surface; the tick lives in the runtime. */
export function createJobUseCases(deps: JobUseCaseDeps): JobUseCases {
  const { callerApps, reads, clock, limits, logger } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock };

  async function accessibleApp(ctx: CallContext, app: string) {
    const loaded = await callerApps.loadOne(ctx, app);
    if (loaded.app === null || !loaded.app.accessible) throw new NotFoundError();
    return { role: loaded.membership.role, userId: loaded.membership.userId, app: loaded.app };
  }

  function decodeCursor(raw: string | undefined) {
    return raw === undefined ? null : deps.cursors.decode(raw, String);
  }

  function checkRunAt(runAt: Date): void {
    if (Number.isNaN(runAt.getTime())) throw invalid("runAt", "This is not a time.");
    const latest = clock().getTime() + limits.scheduleMaxAheadDays * DAY_MS;
    if (runAt.getTime() > latest) {
      throw invalid("runAt", `A job runs at most ${limits.scheduleMaxAheadDays} days ahead.`);
    }
  }

  function checkedJob(jobs: readonly CallableJob[], input: ScheduleJobInput): CallableJob {
    const job = jobs.find((candidate) => candidate.spec.id === input.job);
    if (job === undefined) throw invalid("job", "The app has no such job.");
    if (input.input === null) throw invalid("input", "Job input is a JSON value other than null.");
    if (byteLength(input.input) > limits.eventDataBytes) {
      throw invalid("input", `Job input is at most ${limits.eventDataBytes} bytes.`);
    }
    const parsed = job.spec.input.safeParse(input.input);
    if (!parsed.success) {
      throw new UnprocessableError(underPath("input", toValidationIssues(parsed.error)));
    }
    return job;
  }

  async function checkQuota(scope: JobTxScope, workspaceId: string): Promise<void> {
    const active = await scope.schedules.countActive(workspaceId);
    if (active >= limits.schedulesPerWorkspace) {
      throw invalid("key", "This workspace has as many active schedules as it may hold.");
    }
  }

  async function scheduleJob(
    ctx: CallContext,
    app: string,
    input: ScheduleJobInput,
  ): Promise<ScheduleView> {
    const target = await accessibleApp(ctx, app);
    const existing = await reads.schedules.findActive(ctx.workspaceId, app, input.key);
    const auditTarget = existing === null ? null : { kind: SCHEDULE_TARGET_KIND, id: existing.id };

    return runAudited(auditDeps, ctx, {
      action: SCHEDULE_AUDIT_ACTIONS.created,
      app,
      target: auditTarget,
      run: async (scope) => {
        requireWriter(target.role);
        checkKey(input.key);
        checkRunAt(input.runAt);
        const job = checkedJob(target.app.miniApp.jobs ?? [], input);
        if (existing === null) await checkQuota(scope, ctx.workspaceId);
        const { row, replaced } = await scope.schedules.upsertActive({
          workspaceId: ctx.workspaceId,
          app,
          job: job.spec.id,
          key: input.key,
          kind: ONCE,
          nextRunAt: input.runAt,
          cron: null,
          input: input.input,
          runAsUserId: target.userId,
          createdBy: ctx.actor.id,
        });
        return changed(toScheduleView(row), {
          action: scheduleAction(replaced),
          target: { kind: SCHEDULE_TARGET_KIND, id: row.id },
          summary: { job: row.job, key: row.key, runAt: row.nextRunAt.toISOString() },
        });
      },
    });
  }

  async function cancelSchedule(ctx: CallContext, app: string, key: string): Promise<boolean> {
    const target = await accessibleApp(ctx, app);
    return runAudited(auditDeps, ctx, {
      action: SCHEDULE_AUDIT_ACTIONS.cancelled,
      app,
      target: null,
      run: async (scope) => {
        requireWriter(target.role);
        if (isHostKey(key)) return unchanged(false);
        const cancelled = await scope.schedules.cancel(ctx.workspaceId, app, key);
        if (cancelled === null) return unchanged(false);
        return changed(true, {
          target: { kind: SCHEDULE_TARGET_KIND, id: cancelled.id },
          summary: { job: cancelled.job, key: cancelled.key },
        });
      },
    });
  }

  /** Only subscribers seen by no wider audience than the publisher get the event's data. */
  function subscriberRuns(
    loaded: CallerApps,
    publisherAudience: MiniAppAudience,
    eventId: string,
    name: string,
    occurredAt: Date,
  ): NewAppRun[] {
    const subscribed = loaded.apps.filter(
      (app) =>
        app.status === INSTALLED &&
        app.miniApp.manifest.events.subscribes.includes(name) &&
        audienceWithin(app.installation.audience, publisherAudience),
    );
    return subscribed.map((app) => ({
      workspaceId: loaded.membership.workspaceId,
      handlerKind: APP_RUN_HANDLER.subscriber,
      app: app.installation.app,
      handler: name,
      triggerKind: EVENT_TRIGGER,
      triggerId: eventId,
      dueAt: occurredAt,
      input: NO_RUN_INPUT,
      runAsUserId: loaded.membership.userId,
    }));
  }

  function checkEvent(
    ctx: CallContext,
    loaded: CallerApps,
    app: string,
    input: PublishEventInput,
  ): CallerApp {
    const publisher = loaded.apps.find((candidate) => candidate.installation.app === app);
    if (publisher === undefined || !publisher.accessible) throw new NotFoundError();
    requireWriter(loaded.membership.role);
    const tooLong = input.name.length > limits.eventNameChars;
    const undeclared = !publisher.miniApp.manifest.events.publishes.includes(input.name);
    if (tooLong || undeclared) throw invalid("name", "The app does not publish this event.");
    if (byteLength(input.data) > limits.eventDataBytes) {
      throw invalid("data", `Event data is at most ${limits.eventDataBytes} bytes.`);
    }
    if (hopsOf(ctx) > limits.eventChainMaxHops) {
      throw invalid("name", "Too many events set this one off in turn; it was not published.");
    }
    return publisher;
  }

  async function admitPublish(ctx: CallContext, app: string): Promise<void> {
    const key = [PUBLISH_RATE_KEY_PREFIX, ctx.workspaceId, app].join(RATE_KEY_SEPARATOR);
    const result = await deps.rateLimiter.admit(key);
    if (!result.allowed) throw new RateLimitedError(result.retryAfterMs);
  }

  async function dispatchAfterCommit(ctx: CallContext, refs: readonly RunRef[]): Promise<void> {
    if (!refs.length) return;
    try {
      await deps.dispatcher.dispatch(refs);
    } catch (error) {
      // Committed runs stay pending, and the tick dispatches them again.
      logger.warn({ err: error, requestId: ctx.requestId, runs: refs.length }, "dispatch failed");
    }
  }

  async function publishEvent(ctx: CallContext, app: string, input: PublishEventInput) {
    const loaded = await callerApps.load(ctx);
    const publisher = checkEvent(ctx, loaded, app, input);
    await admitPublish(ctx, app);
    const publisherAudience = publisher.installation.audience;
    const occurredAt = clock();
    const subject =
      input.subject === undefined ? null : { app, kind: input.subject.kind, id: input.subject.id };

    const { eventId, refs } = await deps.uow.run(async (scope) => {
      const event = await scope.events.insert({
        workspaceId: ctx.workspaceId,
        app,
        name: input.name,
        subject,
        data: input.data,
        actor: toEventActor(ctx.actor),
        requestId: ctx.requestId,
        publisherAudience,
        hops: hopsOf(ctx),
        occurredAt,
      });
      const queued = await scope.queue.enqueue(
        subscriberRuns(loaded, publisherAudience, event.id, input.name, occurredAt),
      );
      return { eventId: event.id, refs: queued };
    });
    await dispatchAfterCommit(ctx, refs);
    return { eventId };
  }

  async function listSchedules(
    ctx: CallContext,
    query: ScheduleListQuery,
  ): Promise<KeysetPage<ScheduleListing>> {
    const loaded = await callerApps.load(ctx);
    const apps = filterApps(accessibleApps(loaded), query.app);
    if (!apps.length) return emptyPage();
    const page = await reads.schedules.listActive({
      workspaceId: ctx.workspaceId,
      apps,
      cursor: decodeCursor(query.cursor),
      limit: pageLimit(query.limit, limits.schedulesPageSize, limits.schedulesMaxPageSize),
    });
    return { ...page, items: page.items.map(toListing) };
  }

  async function listJobRuns(
    ctx: CallContext,
    query: JobRunListQuery,
  ): Promise<KeysetPage<JobRunView>> {
    const loaded = await callerApps.load(ctx);
    if (loaded.membership.role !== OWNER) throw new ForbiddenError(OWNERS_ONLY);
    const apps = filterApps([...accessibleApps(loaded), PLATFORM_APP], query.app);
    const page = await reads.runs.list({
      workspaceId: ctx.workspaceId,
      apps,
      statuses: query.status === undefined ? undefined : [query.status],
      cursor: decodeCursor(query.cursor),
      limit: pageLimit(query.limit, limits.jobRunsPageSize, limits.jobRunsMaxPageSize),
    });
    return { ...page, items: page.items.map(toRunView) };
  }

  return { scheduleJob, cancelSchedule, publishEvent, listSchedules, listJobRuns };
}
