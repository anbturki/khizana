import type { KeysetCursor, KeysetPage } from "@anbase/db";
import type { Actor, JsonValue } from "@khizana/host-sdk";
import type {
  ActorKind,
  JobRunHandler,
  JobRunStatus,
  JobRunTrigger,
  MiniAppAudience,
  ResourceRef,
  ScheduleKind,
  ScheduleStatus,
} from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";
import type { NewJobRun, RunOutcome, RunQueue, RunRef } from "./use-case-types";

export const JOB_STORE_KINDS = ["postgres"] as const;
export type JobStoreKind = (typeof JOB_STORE_KINDS)[number];

export interface ScheduleRow {
  readonly id: string;
  readonly workspaceId: string;
  readonly app: string;
  readonly job: string;
  readonly key: string;
  readonly kind: ScheduleKind;
  readonly nextRunAt: Date;
  readonly cron: string | null;
  readonly input: JsonValue;
  readonly runAsUserId: string;
  readonly status: ScheduleStatus;
  readonly createdBy: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type NewSchedule = Omit<ScheduleRow, "id" | "status" | "createdAt" | "updatedAt">;

export interface UpsertedSchedule {
  readonly row: ScheduleRow;
  readonly replaced: boolean;
}

export interface JobRunRow {
  readonly id: string;
  readonly workspaceId: string;
  readonly app: string;
  readonly handlerKind: JobRunHandler;
  readonly handler: string;
  readonly triggerKind: JobRunTrigger;
  readonly triggerId: string;
  readonly dueAt: Date;
  readonly input: JsonValue;
  readonly runAsUserId: string | null;
  readonly status: JobRunStatus;
  readonly attempts: number;
  /** How many times the tick sent the run again after its instance went quiet. */
  readonly recoveries: number;
  readonly lastErrorCode: string | null;
  readonly dispatchedAt: Date | null;
  readonly finishedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface EventActor {
  readonly kind: ActorKind;
  readonly id: string;
  readonly userId: string | null;
}

export interface EventRow {
  readonly id: string;
  readonly workspaceId: string;
  readonly app: string;
  readonly name: string;
  readonly subject: ResourceRef | null;
  readonly data: { readonly [key: string]: JsonValue };
  readonly actor: EventActor;
  readonly requestId: string;
  /** The publishing app's audience when it published; no wider subscriber may receive it. */
  readonly publisherAudience: MiniAppAudience;
  /** How many deliveries led to this event: zero when a member or a job published it. */
  readonly hops: number;
  readonly occurredAt: Date;
}

export type NewEvent = Omit<EventRow, "id">;

interface PageQuery {
  readonly workspaceId: string;
  readonly apps: readonly string[];
  readonly cursor: KeysetCursor<string> | null;
  readonly limit: number;
}

/** Ordered by next run time, then id. */
export type ScheduleListQuery = PageQuery;

/** Newest first. */
export interface JobRunListQuery extends PageQuery {
  readonly statuses?: readonly JobRunStatus[];
}

/** A page of one of the tick's own scans; the position never leaves the process, so it is not encoded. */
export interface ScanQuery {
  readonly after: KeysetCursor<string> | null;
  readonly limit: number;
}

/** `next` is null once a page comes back short. */
export interface ScanPage<T> {
  readonly items: readonly T[];
  readonly next: KeysetCursor<string> | null;
}

export function toScanPage<T>(
  items: readonly T[],
  limit: number,
  positionOf: (row: T) => KeysetCursor<string>,
): ScanPage<T> {
  const last = items.at(-1);
  if (items.length < limit || last === undefined) return { items, next: null };
  return { items, next: positionOf(last) };
}

/** Next run time for a claimed schedule; null finishes it. */
export type NextRunAt = (row: ScheduleRow) => Date | null;

export interface ScheduleRepository {
  findActive(workspaceId: string, app: string, key: string): Promise<ScheduleRow | null>;
  countActive(workspaceId: string): Promise<number>;
  /** Replaces the active schedule with the same workspace, app and key. */
  upsertActive(schedule: NewSchedule): Promise<UpsertedSchedule>;
  cancel(workspaceId: string, app: string, key: string): Promise<ScheduleRow | null>;
  /**
   * Locks due schedules, creates one run for each at its due time, and advances or finishes it.
   * Returns only the runs it created; a run that already exists is not created again.
   */
  claimDue(now: Date, limit: number, next: NextRunAt): Promise<readonly JobRunRow[]>;
  /** Active recurring schedules in every workspace, by workspace then id. */
  listActiveRecurring(query: ScanQuery): Promise<ScanPage<ScheduleRow>>;
  listActive(query: ScheduleListQuery): Promise<KeysetPage<ScheduleRow>>;
}

export interface JobRunRepository {
  /** Skips a run whose trigger, app and due time already have one. */
  insertMany(runs: readonly NewJobRun[]): Promise<readonly JobRunRow[]>;
  find(workspaceId: string, id: string): Promise<JobRunRow | null>;
  /** Counts an attempt and marks the run running; null when it is unknown or already finished. */
  begin(workspaceId: string, id: string, at: Date): Promise<JobRunRow | null>;
  /** False when the run was already finished. */
  finish(workspaceId: string, id: string, outcome: RunOutcome, at: Date): Promise<boolean>;
  /** Marks pending runs dispatched; a run that already began keeps its status. */
  markDispatched(refs: readonly RunRef[], at: Date): Promise<void>;
  /** Moves unfinished runs to the back of the retry order after a dispatch failed. */
  markDispatchFailed(refs: readonly RunRef[], at: Date): Promise<void>;
  /** Pending runs never handed to the durable runtime, last touched before `olderThan`. */
  listUndispatched(olderThan: Date, limit: number): Promise<readonly JobRunRow[]>;
  /** Dispatched or running runs last touched before `olderThan`: their instance went quiet. */
  listLost(olderThan: Date, limit: number): Promise<readonly JobRunRow[]>;
  /** Counts a recovery of an unfinished run; its new count, or null when it already finished. */
  markRecovered(workspaceId: string, id: string, at: Date): Promise<number | null>;
  list(query: JobRunListQuery): Promise<KeysetPage<JobRunRow>>;
  /** Deletes at most `limit` runs created before `before`; how many it deleted. */
  prune(before: Date, limit: number): Promise<number>;
}

export interface EventRepository {
  insert(event: NewEvent): Promise<EventRow>;
  find(workspaceId: string, id: string): Promise<EventRow | null>;
  /** Deletes at most `limit` events that occurred before `before`; how many it deleted. */
  prune(before: Date, limit: number): Promise<number>;
}

export interface JobTxScope {
  readonly schedules: ScheduleRepository;
  readonly runs: JobRunRepository;
  readonly events: EventRepository;
  readonly queue: RunQueue;
  /** Joins the unit of work, so the row commits or rolls back with the change. */
  readonly audit: AuditPort;
}

export interface JobStoreReads {
  readonly schedules: ScheduleRepository;
  readonly runs: JobRunRepository;
  readonly events: EventRepository;
}

export function toEventActor(actor: Actor): EventActor {
  return { kind: actor.kind, id: actor.id, userId: actor.userId };
}
