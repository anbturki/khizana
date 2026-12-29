import type { KeysetCursor, KeysetCursorCodec, KeysetPage } from "@anbase/db";
import type { JsonValue } from "@khizana/host-sdk";
import {
  FINISHED_RUN_STATUSES,
  type JobRunStatus,
  PLATFORM_APP,
  type ScheduleKind,
  type ScheduleStatus,
} from "@khizana/shared/host";
import { APP_RUN_HANDLER } from "../core/job-rules";
import {
  type EventRepository,
  type EventRow,
  type JobRunRepository,
  type JobRunRow,
  type JobStoreReads,
  type ScanPage,
  type ScanQuery,
  type ScheduleRepository,
  type ScheduleRow,
  toScanPage,
} from "../core/job-store";
import type { NewJobRun, RunQueue } from "../core/use-case-types";

export interface MemoryJobStore extends JobStoreReads {
  readonly queue: RunQueue;
  readonly allSchedules: () => readonly ScheduleRow[];
  readonly allRuns: () => readonly JobRunRow[];
}

export interface MemoryJobStoreOptions {
  readonly cursors: Pick<KeysetCursorCodec, "encode">;
  readonly clock?: () => Date;
}

const ACTIVE: ScheduleStatus = "active";
const DONE: ScheduleStatus = "done";
const CANCELLED: ScheduleStatus = "cancelled";
const RECURRING: ScheduleKind = "recurring";
const PENDING: JobRunStatus = "pending";
const DISPATCHED: JobRunStatus = "dispatched";
const RUNNING: JobRunStatus = "running";
const FINISHED: ReadonlySet<JobRunStatus> = new Set(FINISHED_RUN_STATUSES);
const JOB_RUN_TABLE = "job_run";
const SCHEDULE_TABLE = "schedule";
const IN_FLIGHT: ReadonlySet<JobRunStatus> = new Set([DISPATCHED, RUNNING]);

interface Sortable {
  readonly sort: string;
  readonly id: string;
}

function compareAsc(left: Sortable, right: Sortable): number {
  if (left.sort !== right.sort) return left.sort < right.sort ? -1 : 1;
  if (left.id === right.id) return 0;
  return left.id < right.id ? -1 : 1;
}

function isAfter(item: Sortable, cursor: KeysetCursor<string>, direction: 1 | -1): boolean {
  return compareAsc(item, { sort: cursor.sortValue, id: cursor.id }) * direction > 0;
}

function page<T>(
  rows: readonly T[],
  sortable: (row: T) => Sortable,
  direction: 1 | -1,
  cursor: KeysetCursor<string> | null,
  limit: number,
  codec: Pick<KeysetCursorCodec, "encode">,
): KeysetPage<T> {
  const ordered = [...rows].sort((a, b) => compareAsc(sortable(a), sortable(b)) * direction);
  const after =
    cursor === null ? ordered : ordered.filter((row) => isAfter(sortable(row), cursor, direction));
  const items = after.slice(0, limit);
  const last = items.at(-1);
  const hasMore = after.length > limit;
  const nextCursor =
    hasMore && last !== undefined
      ? codec.encode({ sortValue: sortable(last).sort, id: sortable(last).id })
      : null;
  return { items, hasMore, nextCursor };
}

/** Ascending by sort value then id, from just past `query.after`, as the Postgres scans read. */
export function scanRows<T>(
  rows: readonly T[],
  sortable: (row: T) => Sortable,
  query: ScanQuery,
): ScanPage<T> {
  const { after } = query;
  const ordered = [...rows].sort((a, b) => compareAsc(sortable(a), sortable(b)));
  const remaining =
    after === null ? ordered : ordered.filter((row) => isAfter(sortable(row), after, 1));
  return toScanPage(remaining.slice(0, query.limit), query.limit, (row) => {
    const { sort, id } = sortable(row);
    return { sortValue: sort, id };
  });
}

function pruneOldest<T extends { readonly id: string }>(
  rows: Map<string, T>,
  before: Date,
  limit: number,
  at: (row: T) => Date,
): number {
  const expired = [...rows.values()]
    .filter((row) => at(row).getTime() < before.getTime())
    .sort((a, b) => at(a).getTime() - at(b).getTime())
    .slice(0, limit);
  for (const row of expired) rows.delete(row.id);
  return expired.length;
}

// Postgres refuses these: `job_run.input` and `schedule.input` are `jsonb not null`.
function requireInput(input: JsonValue, table: string): void {
  if (input === null) {
    throw new Error(
      `null value in column "input" of relation "${table}" violates not-null constraint`,
    );
  }
}

function oldestTouchedFirst(rows: readonly JobRunRow[]): JobRunRow[] {
  return [...rows].sort((a, b) =>
    compareAsc(
      { sort: a.updatedAt.toISOString(), id: a.id },
      { sort: b.updatedAt.toISOString(), id: b.id },
    ),
  );
}

function runKey(
  run: Pick<JobRunRow, "workspaceId" | "triggerKind" | "triggerId" | "app" | "dueAt">,
) {
  return JSON.stringify([run.workspaceId, run.triggerKind, run.triggerId, run.app, run.dueAt]);
}

function scheduleKey(row: Pick<ScheduleRow, "workspaceId" | "app" | "key">): string {
  return JSON.stringify([row.workspaceId, row.app, row.key]);
}

/** The job tables in memory, with the unique keys and row semantics of the Postgres adapter. */
export function createMemoryJobStore(options: MemoryJobStoreOptions): MemoryJobStore {
  const clock = options.clock ?? (() => new Date());
  const schedules = new Map<string, ScheduleRow>();
  const runs = new Map<string, JobRunRow>();
  const events = new Map<string, EventRow>();

  function activeRow(workspaceId: string, app: string, key: string): ScheduleRow | undefined {
    const wanted = scheduleKey({ workspaceId, app, key });
    return [...schedules.values()].find(
      (row) => row.status === ACTIVE && scheduleKey(row) === wanted,
    );
  }

  function toRow(run: NewJobRun): JobRunRow {
    const now = clock();
    const shared = {
      id: crypto.randomUUID(),
      workspaceId: run.workspaceId,
      triggerKind: run.triggerKind,
      triggerId: run.triggerId,
      dueAt: run.dueAt,
      input: run.input,
      status: PENDING,
      attempts: 0,
      recoveries: 0,
      lastErrorCode: null,
      dispatchedAt: null,
      finishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    if (run.handlerKind === PLATFORM_APP) {
      return {
        ...shared,
        app: PLATFORM_APP,
        handlerKind: run.handlerKind,
        handler: run.handler,
        runAsUserId: null,
      };
    }
    return {
      ...shared,
      app: run.app,
      handlerKind: run.handlerKind,
      handler: run.handler,
      runAsUserId: run.runAsUserId,
    };
  }

  function update(id: string, change: Partial<JobRunRow>): JobRunRow | null {
    const current = runs.get(id);
    if (current === undefined) return null;
    const next = { ...current, ...change };
    runs.set(id, next);
    return next;
  }

  function unfinished(workspaceId: string, id: string): JobRunRow | null {
    const run = runs.get(id);
    const live = run !== undefined && run.workspaceId === workspaceId && !FINISHED.has(run.status);
    return live ? run : null;
  }

  const runRepository: JobRunRepository = {
    async insertMany(newRuns) {
      const taken = new Set([...runs.values()].map(runKey));
      const created: JobRunRow[] = [];
      for (const run of newRuns) requireInput(run.input, JOB_RUN_TABLE);
      for (const run of newRuns) {
        const row = toRow(run);
        if (taken.has(runKey(row))) continue;
        taken.add(runKey(row));
        runs.set(row.id, row);
        created.push(row);
      }
      return created;
    },
    async find(workspaceId, id) {
      const run = runs.get(id);
      return run?.workspaceId === workspaceId ? run : null;
    },
    async begin(workspaceId, id, at) {
      const run = unfinished(workspaceId, id);
      if (run === null) return null;
      return update(id, { status: RUNNING, attempts: run.attempts + 1, updatedAt: at });
    },
    async finish(workspaceId, id, outcome, at) {
      if (unfinished(workspaceId, id) === null) return false;
      update(id, {
        status: outcome.status,
        lastErrorCode: outcome.errorCode,
        finishedAt: at,
        updatedAt: at,
      });
      return true;
    },
    async markDispatched(refs, at) {
      for (const ref of refs) {
        const run = runs.get(ref.runId);
        const eligible =
          run !== undefined && run.workspaceId === ref.workspaceId && run.dispatchedAt === null;
        if (!eligible) continue;
        const status = run.status === PENDING ? DISPATCHED : run.status;
        update(run.id, { dispatchedAt: at, status, updatedAt: at });
      }
    },
    async markDispatchFailed(refs, at) {
      for (const ref of refs) {
        if (unfinished(ref.workspaceId, ref.runId) !== null) update(ref.runId, { updatedAt: at });
      }
    },
    async listUndispatched(olderThan, limit) {
      const stale = [...runs.values()].filter(
        (run) =>
          run.status === PENDING &&
          run.dispatchedAt === null &&
          run.updatedAt.getTime() < olderThan.getTime(),
      );
      return oldestTouchedFirst(stale).slice(0, limit);
    },
    async listLost(olderThan, limit) {
      const quiet = [...runs.values()].filter(
        (run) => IN_FLIGHT.has(run.status) && run.updatedAt.getTime() < olderThan.getTime(),
      );
      return oldestTouchedFirst(quiet).slice(0, limit);
    },
    async markRecovered(workspaceId, id, at) {
      const run = unfinished(workspaceId, id);
      if (run === null) return null;
      return update(id, { recoveries: run.recoveries + 1, updatedAt: at })?.recoveries ?? null;
    },
    async list(query) {
      const statuses = query.statuses;
      const rows = [...runs.values()].filter(
        (run) =>
          run.workspaceId === query.workspaceId &&
          query.apps.includes(run.app) &&
          (statuses === undefined || !statuses.length || statuses.includes(run.status)),
      );
      const sortable = (run: JobRunRow) => ({ sort: run.createdAt.toISOString(), id: run.id });
      return page(rows, sortable, -1, query.cursor, query.limit, options.cursors);
    },
    async prune(before, limit) {
      return pruneOldest(runs, before, limit, (run) => run.createdAt);
    },
  };

  const scheduleRepository: ScheduleRepository = {
    async findActive(workspaceId, app, key) {
      return activeRow(workspaceId, app, key) ?? null;
    },
    async countActive(workspaceId) {
      return [...schedules.values()].filter(
        (row) => row.workspaceId === workspaceId && row.status === ACTIVE,
      ).length;
    },
    async upsertActive(value) {
      requireInput(value.input, SCHEDULE_TABLE);
      const now = clock();
      const current = activeRow(value.workspaceId, value.app, value.key);
      const row: ScheduleRow = {
        ...value,
        id: current?.id ?? crypto.randomUUID(),
        status: ACTIVE,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      };
      schedules.set(row.id, row);
      return { row, replaced: current !== undefined };
    },
    async cancel(workspaceId, app, key) {
      const current = activeRow(workspaceId, app, key);
      if (current === undefined) return null;
      const row = { ...current, status: CANCELLED, updatedAt: clock() };
      schedules.set(row.id, row);
      return row;
    },
    async claimDue(now, limit, next) {
      const due = [...schedules.values()]
        .filter((row) => row.status === ACTIVE && row.nextRunAt.getTime() <= now.getTime())
        .sort((a, b) =>
          compareAsc(
            { sort: a.nextRunAt.toISOString(), id: a.id },
            { sort: b.nextRunAt.toISOString(), id: b.id },
          ),
        )
        .slice(0, limit);
      const created = await runRepository.insertMany(
        due.map((row) => ({
          workspaceId: row.workspaceId,
          handlerKind: APP_RUN_HANDLER.job,
          app: row.app,
          handler: row.job,
          triggerKind: "schedule",
          triggerId: row.id,
          dueAt: row.nextRunAt,
          input: row.input,
          runAsUserId: row.runAsUserId,
        })),
      );
      for (const row of due) {
        const nextRunAt = next(row);
        const change = nextRunAt === null ? { status: DONE } : { nextRunAt };
        schedules.set(row.id, { ...row, ...change, updatedAt: now });
      }
      return created;
    },
    async listActiveRecurring(query) {
      const recurring = [...schedules.values()].filter(
        (row) => row.status === ACTIVE && row.kind === RECURRING,
      );
      return scanRows(recurring, (row) => ({ sort: row.workspaceId, id: row.id }), query);
    },
    async listActive(query) {
      const rows = [...schedules.values()].filter(
        (row) =>
          row.workspaceId === query.workspaceId &&
          row.status === ACTIVE &&
          query.apps.includes(row.app),
      );
      const sortable = (row: ScheduleRow) => ({ sort: row.nextRunAt.toISOString(), id: row.id });
      return page(rows, sortable, 1, query.cursor, query.limit, options.cursors);
    },
  };

  const eventRepository: EventRepository = {
    async insert(value) {
      const row = { ...value, id: crypto.randomUUID() };
      events.set(row.id, row);
      return row;
    },
    async find(workspaceId, id) {
      const row = events.get(id);
      return row?.workspaceId === workspaceId ? row : null;
    },
    async prune(before, limit) {
      return pruneOldest(events, before, limit, (row) => row.occurredAt);
    },
  };

  return {
    schedules: scheduleRepository,
    runs: runRepository,
    events: eventRepository,
    queue: {
      async enqueue(newRuns) {
        const created = await runRepository.insertMany(newRuns);
        return created.map((run) => ({ workspaceId: run.workspaceId, runId: run.id }));
      },
    },
    allSchedules: () => [...schedules.values()],
    allRuns: () => [...runs.values()],
  };
}
