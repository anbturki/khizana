import {
  fetchKeysetPage,
  type KeysetCursorCodec,
  type KeysetDirection,
  keysetOrderBy,
  keysetSeek,
} from "@anbase/db";
import { event, type HostDbExecutor, jobRun, schedule } from "@khizana/db/host";
import {
  FINISHED_RUN_STATUSES,
  type JobRunStatus,
  PLATFORM_APP,
  type ScheduleKind,
  type ScheduleStatus,
} from "@khizana/shared/host";
import { and, asc, eq, inArray, isNull, lt, lte, notInArray, type SQL, sql } from "drizzle-orm";
import { APP_RUN_HANDLER } from "../core/job-rules";
import {
  type EventRepository,
  type EventRow,
  type JobRunRepository,
  type JobStoreReads,
  type NextRunAt,
  type ScheduleRepository,
  type ScheduleRow,
  toScanPage,
} from "../core/job-store";
import type { NewAppRun, NewJobRun, RunQueue } from "../core/use-case-types";

type StoredEvent = typeof event.$inferSelect;

export interface DrizzleJobStoreOptions {
  readonly cursors: Pick<KeysetCursorCodec, "encode">;
}

export interface DrizzleJobStore extends JobStoreReads {
  readonly queue: RunQueue;
}

const ACTIVE: ScheduleStatus = "active";
const DONE: ScheduleStatus = "done";
const CANCELLED: ScheduleStatus = "cancelled";
const RECURRING: ScheduleKind = "recurring";
const PENDING: JobRunStatus = "pending";
const DISPATCHED: JobRunStatus = "dispatched";
const RUNNING: JobRunStatus = "running";
const IN_FLIGHT = [DISPATCHED, RUNNING] as const satisfies readonly JobRunStatus[];
const SCHEDULE_TRIGGER: NewAppRun["triggerKind"] = "schedule";
const SCHEDULE_ORDER: KeysetDirection = "asc";
const RUN_ORDER: KeysetDirection = "desc";
// Workspace and id never change, so a row a reconcile writes does not move within the scan.
const SCAN_ORDER: KeysetDirection = "asc";

// A literal, not a parameter: Postgres matches ON CONFLICT to the partial unique index only when
// this predicate provably implies the index's own `status in ('active')`.
const ACTIVE_SCHEDULE = sql`${schedule.status} = ${sql.raw(`'${ACTIVE}'`)}`;

function activeKey(workspaceId: string, app: string, key: string): SQL | undefined {
  return and(
    eq(schedule.workspaceId, workspaceId),
    eq(schedule.app, app),
    eq(schedule.key, key),
    eq(schedule.status, ACTIVE),
  );
}

function unfinished(workspaceId: string, id: string): SQL | undefined {
  return and(
    eq(jobRun.workspaceId, workspaceId),
    eq(jobRun.id, id),
    notInArray(jobRun.status, [...FINISHED_RUN_STATUSES]),
  );
}

function toRunValues(run: NewJobRun) {
  const base = {
    workspaceId: run.workspaceId,
    triggerKind: run.triggerKind,
    triggerId: run.triggerId,
    dueAt: run.dueAt,
    input: run.input,
    status: PENDING,
  };
  if (run.handlerKind === PLATFORM_APP) {
    return { ...base, app: PLATFORM_APP, handlerKind: run.handlerKind, handler: run.handler };
  }
  return {
    ...base,
    app: run.app,
    handlerKind: run.handlerKind,
    handler: run.handler,
    runAsUserId: run.runAsUserId,
  };
}

function toEventRow(row: StoredEvent): EventRow {
  const { subjectApp, subjectKind, subjectId } = row;
  const hasSubject = subjectApp !== null && subjectKind !== null && subjectId !== null;
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    app: row.app,
    name: row.name,
    subject: hasSubject ? { app: subjectApp, kind: subjectKind, id: subjectId } : null,
    data: row.data,
    actor: { kind: row.actorKind, id: row.actorId, userId: row.actorUserId },
    requestId: row.requestId,
    publisherAudience: row.publisherAudience,
    hops: row.hops,
    occurredAt: row.occurredAt,
  };
}

function createRunRepository(
  exec: HostDbExecutor,
  options: DrizzleJobStoreOptions,
): JobRunRepository {
  return {
    async insertMany(runs) {
      if (!runs.length) return [];
      return exec.insert(jobRun).values(runs.map(toRunValues)).onConflictDoNothing().returning();
    },

    async find(workspaceId, id) {
      const [row] = await exec
        .select()
        .from(jobRun)
        .where(and(eq(jobRun.workspaceId, workspaceId), eq(jobRun.id, id)));
      return row ?? null;
    },

    async begin(workspaceId, id, at) {
      const [row] = await exec
        .update(jobRun)
        .set({ status: RUNNING, attempts: sql`${jobRun.attempts} + 1`, updatedAt: at })
        .where(unfinished(workspaceId, id))
        .returning();
      return row ?? null;
    },

    async finish(workspaceId, id, outcome, at) {
      const finished = await exec
        .update(jobRun)
        .set({
          status: outcome.status,
          lastErrorCode: outcome.errorCode,
          finishedAt: at,
          updatedAt: at,
        })
        .where(unfinished(workspaceId, id))
        .returning({ id: jobRun.id });
      return finished.length > 0;
    },

    async markDispatched(refs, at) {
      if (!refs.length) return;
      const ids = refs.map((ref) => ref.runId);
      const workspaceIds = [...new Set(refs.map((ref) => ref.workspaceId))];
      await exec
        .update(jobRun)
        .set({
          dispatchedAt: at,
          status: sql`case when ${jobRun.status} = ${PENDING} then ${DISPATCHED} else ${jobRun.status} end`,
          updatedAt: at,
        })
        .where(
          and(
            inArray(jobRun.id, ids),
            inArray(jobRun.workspaceId, workspaceIds),
            isNull(jobRun.dispatchedAt),
          ),
        );
    },

    async markDispatchFailed(refs, at) {
      if (!refs.length) return;
      await exec
        .update(jobRun)
        .set({ updatedAt: at })
        .where(
          and(
            inArray(
              jobRun.id,
              refs.map((ref) => ref.runId),
            ),
            inArray(jobRun.workspaceId, [...new Set(refs.map((ref) => ref.workspaceId))]),
            notInArray(jobRun.status, [...FINISHED_RUN_STATUSES]),
          ),
        );
    },

    listLost(olderThan, limit) {
      return exec
        .select()
        .from(jobRun)
        .where(and(inArray(jobRun.status, [...IN_FLIGHT]), lt(jobRun.updatedAt, olderThan)))
        .orderBy(asc(jobRun.updatedAt), asc(jobRun.id))
        .limit(limit);
    },

    async markRecovered(workspaceId, id, at) {
      const [row] = await exec
        .update(jobRun)
        .set({ recoveries: sql`${jobRun.recoveries} + 1`, updatedAt: at })
        .where(unfinished(workspaceId, id))
        .returning({ recoveries: jobRun.recoveries });
      return row?.recoveries ?? null;
    },

    listUndispatched(olderThan, limit) {
      return exec
        .select()
        .from(jobRun)
        .where(
          and(
            eq(jobRun.status, PENDING),
            isNull(jobRun.dispatchedAt),
            lt(jobRun.updatedAt, olderThan),
          ),
        )
        .orderBy(asc(jobRun.updatedAt), asc(jobRun.id))
        .limit(limit);
    },

    list(query) {
      const statuses = query.statuses?.length
        ? inArray(jobRun.status, [...query.statuses])
        : undefined;
      const after = query.cursor
        ? keysetSeek(jobRun.createdAt, jobRun.id, query.cursor, RUN_ORDER)
        : undefined;
      const where = and(
        eq(jobRun.workspaceId, query.workspaceId),
        inArray(jobRun.app, [...query.apps]),
        statuses,
        after,
      );
      return fetchKeysetPage(
        (limit) =>
          exec
            .select()
            .from(jobRun)
            .where(where)
            .orderBy(...keysetOrderBy(jobRun.createdAt, jobRun.id, RUN_ORDER))
            .limit(limit),
        query.limit,
        (last) => options.cursors.encode({ sortValue: last.createdAt.toISOString(), id: last.id }),
      );
    },

    async prune(before, limit) {
      const expired = exec
        .select({ id: jobRun.id })
        .from(jobRun)
        .where(lt(jobRun.createdAt, before))
        .limit(limit);
      const deleted = await exec.delete(jobRun).where(inArray(jobRun.id, expired));
      return deleted.count;
    },
  };
}

function createScheduleRepository(
  exec: HostDbExecutor,
  runs: JobRunRepository,
  options: DrizzleJobStoreOptions,
): ScheduleRepository {
  async function advance(row: ScheduleRow, next: NextRunAt, at: Date): Promise<void> {
    const nextRunAt = next(row);
    const change = nextRunAt === null ? { status: DONE } : { nextRunAt };
    await exec
      .update(schedule)
      .set({ ...change, updatedAt: at })
      .where(eq(schedule.id, row.id));
  }

  return {
    async findActive(workspaceId, app, key) {
      const [row] = await exec
        .select()
        .from(schedule)
        .where(activeKey(workspaceId, app, key));
      return row ?? null;
    },

    countActive(workspaceId) {
      return exec.$count(
        schedule,
        and(eq(schedule.workspaceId, workspaceId), eq(schedule.status, ACTIVE)),
      );
    },

    async upsertActive(value) {
      const [current] = await exec
        .select({ id: schedule.id })
        .from(schedule)
        .where(activeKey(value.workspaceId, value.app, value.key))
        .for("update");
      const replaceable = {
        job: value.job,
        kind: value.kind,
        nextRunAt: value.nextRunAt,
        cron: value.cron,
        input: value.input,
        runAsUserId: value.runAsUserId,
        createdBy: value.createdBy,
        updatedAt: sql`now()`,
      };
      const [row] = await exec
        .insert(schedule)
        .values({ ...value, status: ACTIVE })
        .onConflictDoUpdate({
          target: [schedule.workspaceId, schedule.app, schedule.key],
          targetWhere: ACTIVE_SCHEDULE,
          set: replaceable,
        })
        .returning();
      if (row === undefined) throw new Error("schedule upsert returned no row");
      return { row, replaced: current !== undefined };
    },

    async cancel(workspaceId, app, key) {
      const [row] = await exec
        .update(schedule)
        .set({ status: CANCELLED })
        .where(activeKey(workspaceId, app, key))
        .returning();
      return row ?? null;
    },

    async claimDue(now, limit, next) {
      const due = await exec
        .select()
        .from(schedule)
        .where(and(eq(schedule.status, ACTIVE), lte(schedule.nextRunAt, now)))
        .orderBy(asc(schedule.nextRunAt), asc(schedule.id))
        .limit(limit)
        .for("update", { skipLocked: true });
      if (!due.length) return [];
      const created = await runs.insertMany(
        due.map((row) => ({
          workspaceId: row.workspaceId,
          handlerKind: APP_RUN_HANDLER.job,
          app: row.app,
          handler: row.job,
          triggerKind: SCHEDULE_TRIGGER,
          triggerId: row.id,
          dueAt: row.nextRunAt,
          input: row.input,
          runAsUserId: row.runAsUserId,
        })),
      );
      for (const row of due) await advance(row, next, now);
      return created;
    },

    async listActiveRecurring(query) {
      const after = query.after
        ? keysetSeek(schedule.workspaceId, schedule.id, query.after, SCAN_ORDER)
        : undefined;
      const rows = await exec
        .select()
        .from(schedule)
        .where(and(eq(schedule.status, ACTIVE), eq(schedule.kind, RECURRING), after))
        .orderBy(...keysetOrderBy(schedule.workspaceId, schedule.id, SCAN_ORDER))
        .limit(query.limit);
      return toScanPage(rows, query.limit, (row) => ({ sortValue: row.workspaceId, id: row.id }));
    },

    listActive(query) {
      const after = query.cursor
        ? keysetSeek(schedule.nextRunAt, schedule.id, query.cursor, SCHEDULE_ORDER)
        : undefined;
      const where = and(
        eq(schedule.workspaceId, query.workspaceId),
        eq(schedule.status, ACTIVE),
        inArray(schedule.app, [...query.apps]),
        after,
      );
      return fetchKeysetPage(
        (limit) =>
          exec
            .select()
            .from(schedule)
            .where(where)
            .orderBy(...keysetOrderBy(schedule.nextRunAt, schedule.id, SCHEDULE_ORDER))
            .limit(limit),
        query.limit,
        (last) => options.cursors.encode({ sortValue: last.nextRunAt.toISOString(), id: last.id }),
      );
    },
  };
}

function createEventRepository(exec: HostDbExecutor): EventRepository {
  return {
    async insert(value) {
      const [row] = await exec
        .insert(event)
        .values({
          workspaceId: value.workspaceId,
          app: value.app,
          name: value.name,
          subjectApp: value.subject?.app ?? null,
          subjectKind: value.subject?.kind ?? null,
          subjectId: value.subject?.id ?? null,
          data: value.data,
          actorKind: value.actor.kind,
          actorId: value.actor.id,
          actorUserId: value.actor.userId,
          requestId: value.requestId,
          publisherAudience: value.publisherAudience,
          hops: value.hops,
          occurredAt: value.occurredAt,
        })
        .returning();
      if (row === undefined) throw new Error("event insert returned no row");
      return toEventRow(row);
    },

    async find(workspaceId, id) {
      const [row] = await exec
        .select()
        .from(event)
        .where(and(eq(event.workspaceId, workspaceId), eq(event.id, id)));
      return row === undefined ? null : toEventRow(row);
    },

    async prune(before, limit) {
      const expired = exec
        .select({ id: event.id })
        .from(event)
        .where(lt(event.occurredAt, before))
        .limit(limit);
      const deleted = await exec.delete(event).where(inArray(event.id, expired));
      return deleted.count;
    },
  };
}

/** Every repository runs on `exec`, so inside a transaction they commit or roll back together. */
export function createDrizzleJobStore(
  exec: HostDbExecutor,
  options: DrizzleJobStoreOptions,
): DrizzleJobStore {
  const runs = createRunRepository(exec, options);
  return {
    schedules: createScheduleRepository(exec, runs, options),
    runs,
    events: createEventRepository(exec),
    queue: {
      async enqueue(newRuns) {
        const created = await runs.insertMany(newRuns);
        return created.map((run) => ({ workspaceId: run.workspaceId, runId: run.id }));
      },
    },
  };
}
