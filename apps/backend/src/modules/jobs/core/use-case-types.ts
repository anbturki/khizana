import type { KeysetPage } from "@anbase/db";
import type {
  JsonValue,
  PublishEventInput,
  ScheduleJobInput,
  ScheduleView,
} from "@khizana/host-sdk";
import type {
  AppRunHandler,
  FinishedRunStatus,
  JobRunHandler,
  JobRunStatus,
  JobRunTrigger,
  PLATFORM_APP,
  PlatformJob,
  ScheduleKind,
} from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";

export interface RunRef {
  readonly workspaceId: string;
  readonly runId: string;
  /** Set when the tick sends a lost run again, so the runtime starts a new instance for it. */
  readonly recovery?: number;
}

interface NewRunBase {
  readonly workspaceId: string;
  readonly triggerKind: JobRunTrigger;
  readonly triggerId: string;
  readonly dueAt: Date;
  readonly input: JsonValue;
}

/** A mini-app job or event delivery; it acts as a member. */
export interface NewAppRun extends NewRunBase {
  readonly handlerKind: AppRunHandler;
  readonly app: string;
  /** The job id, or the event name for a subscriber. */
  readonly handler: string;
  readonly runAsUserId: string;
}

/** Host work such as an email send or a file purge; it acts as no member. */
export interface NewPlatformRun extends NewRunBase {
  readonly handlerKind: typeof PLATFORM_APP;
  readonly handler: PlatformJob;
}

export type NewJobRun = NewAppRun | NewPlatformRun;

/** Called inside a unit of work; the caller dispatches after commit, and the tick re-dispatches stragglers. */
export interface RunQueue {
  enqueue(runs: readonly NewJobRun[]): Promise<readonly RunRef[]>;
}

export interface RunDispatcher {
  dispatch(runs: readonly RunRef[]): Promise<void>;
}

export interface RunOutcome {
  readonly status: FinishedRunStatus;
  readonly errorCode: string | null;
}

export interface PlatformRun {
  readonly workspaceId: string;
  readonly runId: string;
  readonly triggerId: string;
  readonly input: JsonValue;
  readonly attempt: number;
}

/** Throws only on a transient failure, so the durable runtime retries the run. */
export type PlatformJobHandler = (run: PlatformRun) => Promise<RunOutcome>;
export type PlatformJobHandlers = { readonly [J in PlatformJob]: PlatformJobHandler };

export interface ScheduleListing extends ScheduleView {
  readonly app: string;
  readonly kind: ScheduleKind;
  readonly cron: string | null;
}

export interface ScheduleListQuery {
  readonly app?: string;
  readonly cursor?: string;
  readonly limit?: number;
}

export interface JobRunView {
  readonly id: string;
  readonly app: string;
  readonly handlerKind: JobRunHandler;
  readonly handler: string;
  readonly triggerKind: JobRunTrigger;
  readonly status: JobRunStatus;
  readonly attempts: number;
  /** A code only, never a message or a stack. */
  readonly lastErrorCode: string | null;
  readonly dueAt: Date;
  readonly finishedAt: Date | null;
  readonly createdAt: Date;
}

export interface JobRunListQuery {
  readonly app?: string;
  readonly status?: JobRunStatus;
  readonly cursor?: string;
  readonly limit?: number;
}

export interface JobUseCases {
  scheduleJob(ctx: CallContext, app: string, input: ScheduleJobInput): Promise<ScheduleView>;
  cancelSchedule(ctx: CallContext, app: string, key: string): Promise<boolean>;
  publishEvent(
    ctx: CallContext,
    app: string,
    input: PublishEventInput,
  ): Promise<{ readonly eventId: string }>;
  /** Any member; schedules of apps they may open only. */
  listSchedules(ctx: CallContext, query: ScheduleListQuery): Promise<KeysetPage<ScheduleListing>>;
  /** Owners only. */
  listJobRuns(ctx: CallContext, query: JobRunListQuery): Promise<KeysetPage<JobRunView>>;
}

/** Driven by the durable runtime, never by a caller, so it takes no call context. */
export interface JobRuntime {
  tick(now: Date): Promise<void>;
  execute(ref: RunRef): Promise<void>;
}
