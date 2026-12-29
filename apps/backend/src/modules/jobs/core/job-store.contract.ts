import { describe, expect, test } from "bun:test";
import type { KeysetCursor } from "@anbase/db";
import type { ScheduleKind } from "@khizana/shared/host";
import type {
  EventRepository,
  JobStoreReads,
  NewSchedule,
  NextRunAt,
  ScanPage,
  ScanQuery,
} from "./job-store";
import type { NewAppRun, NewPlatformRun, RunQueue } from "./use-case-types";

export interface JobStoreHarness {
  readonly store: JobStoreReads & { readonly queue: RunQueue };
  /** Two workspaces the store accepts rows for. */
  readonly ws: { readonly a: string; readonly b: string };
  readonly decodeCursor: (raw: string) => KeysetCursor<string> | null;
}

export type WithJobStore = (work: (harness: JobStoreHarness) => Promise<void>) => Promise<void>;

const APP = "fixture";
const OTHER_APP = "other";
const USER = "user-contract";
const MINUTE_MS = 60_000;
// Long before any row a live process writes to the same database, so the cross-workspace claim
// and lost-run reads see only what this test wrote.
const NOW = new Date("2001-06-01T10:00:00.000Z");
const FAR_PAST = new Date("2000-01-01T00:00:00.000Z");
const FAR_FUTURE = new Date("2100-01-01T00:00:00.000Z");
const LATE = new Date("2099-01-01T00:00:00.000Z");
const PAGE_SIZE = 2;
const PAGED_ROWS = 5;
const ONCE: ScheduleKind = "once";
const RECURRING: ScheduleKind = "recurring";

function minutesFrom(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * MINUTE_MS);
}

function newSchedule(workspaceId: string, overrides: Partial<NewSchedule> = {}): NewSchedule {
  return {
    workspaceId,
    app: APP,
    job: "remind",
    key: "remind:1",
    kind: ONCE,
    nextRunAt: minutesFrom(NOW, -1),
    cron: null,
    input: { taskId: "t-1" },
    runAsUserId: USER,
    createdBy: USER,
    ...overrides,
  };
}

function recurring(workspaceId: string, key: string): NewSchedule {
  return newSchedule(workspaceId, { key, kind: RECURRING, cron: "* * * * *" });
}

function appRun(workspaceId: string, overrides: Partial<NewAppRun> = {}): NewAppRun {
  return {
    workspaceId,
    handlerKind: "app_subscriber",
    app: APP,
    handler: "fixture.changed",
    triggerKind: "event",
    triggerId: crypto.randomUUID(),
    dueAt: NOW,
    input: {},
    runAsUserId: USER,
    ...overrides,
  };
}

function platformRun(workspaceId: string): NewPlatformRun {
  return {
    workspaceId,
    handlerKind: "platform",
    handler: "notify.deliver",
    triggerKind: "host",
    triggerId: crypto.randomUUID(),
    dueAt: NOW,
    input: { notificationId: "n-1" },
  };
}

async function scanEvery<T>(read: (query: ScanQuery) => Promise<ScanPage<T>>): Promise<T[]> {
  const rows: T[] = [];
  let after: KeysetCursor<string> | null = null;
  do {
    const page: ScanPage<T> = await read({ after, limit: PAGE_SIZE });
    expect(page.items.length).toBeLessThanOrEqual(PAGE_SIZE);
    rows.push(...page.items);
    after = page.next;
  } while (after !== null);
  return rows;
}

async function pruneEvery(table: Pick<EventRepository, "prune">, before: Date): Promise<number> {
  let total = 0;
  let deleted = 0;
  do {
    deleted = await table.prune(before, PAGE_SIZE);
    expect(deleted).toBeLessThanOrEqual(PAGE_SIZE);
    total += deleted;
  } while (deleted === PAGE_SIZE);
  return total;
}

const oneMinuteLater: NextRunAt = (row) => (row.cron === null ? null : minutesFrom(NOW, 1));

export function describeJobStoreContract(name: string, withStore: WithJobStore): void {
  describe(`job store contract (${name})`, () => {
    describe("schedules", () => {
      test("an upsert with the same key replaces the active schedule in place", () =>
        withStore(async ({ store, ws }) => {
          const first = await store.schedules.upsertActive(newSchedule(ws.a));
          const later = minutesFrom(NOW, 30);
          const second = await store.schedules.upsertActive(
            newSchedule(ws.a, { nextRunAt: later, input: { taskId: "t-2" } }),
          );
          expect(first.replaced).toBe(false);
          expect(second.replaced).toBe(true);
          expect(second.row.id).toBe(first.row.id);
          expect(second.row.nextRunAt.toISOString()).toBe(later.toISOString());
          expect(second.row.input).toEqual({ taskId: "t-2" });
          expect(await store.schedules.countActive(ws.a)).toBe(1);
        }));

      test("a cancelled key can be scheduled again as a new schedule", () =>
        withStore(async ({ store, ws }) => {
          const first = await store.schedules.upsertActive(newSchedule(ws.a));
          const cancelled = await store.schedules.cancel(ws.a, APP, "remind:1");
          expect(cancelled?.status).toBe("cancelled");
          expect(await store.schedules.cancel(ws.a, APP, "remind:1")).toBeNull();
          const again = await store.schedules.upsertActive(newSchedule(ws.a));
          expect(again.replaced).toBe(false);
          expect(again.row.id).not.toBe(first.row.id);
        }));

      test("reads and cancels are scoped to the workspace", () =>
        withStore(async ({ store, ws }) => {
          await store.schedules.upsertActive(newSchedule(ws.a));
          expect(await store.schedules.findActive(ws.b, APP, "remind:1")).toBeNull();
          expect(await store.schedules.cancel(ws.b, APP, "remind:1")).toBeNull();
          expect(await store.schedules.countActive(ws.b)).toBe(0);
          expect(await store.schedules.findActive(ws.a, APP, "remind:1")).not.toBeNull();
        }));

      test("a due once schedule gives one run at its due time and is done", () =>
        withStore(async ({ store, ws }) => {
          const { row } = await store.schedules.upsertActive(newSchedule(ws.a));
          const runs = await store.schedules.claimDue(NOW, 10, oneMinuteLater);
          expect(runs).toHaveLength(1);
          const [run] = runs;
          expect(run?.triggerKind).toBe("schedule");
          expect(run?.triggerId).toBe(row.id);
          expect(run?.handlerKind).toBe("app_job");
          expect(run?.handler).toBe("remind");
          expect(run?.dueAt.toISOString()).toBe(row.nextRunAt.toISOString());
          expect(run?.input).toEqual({ taskId: "t-1" });
          expect(run?.runAsUserId).toBe(USER);
          expect(run?.status).toBe("pending");
          expect(await store.schedules.findActive(ws.a, APP, "remind:1")).toBeNull();
        }));

      test("a recurring schedule advances to its next time and stays active", () =>
        withStore(async ({ store, ws }) => {
          await store.schedules.upsertActive(recurring(ws.a, "digest"));
          await store.schedules.claimDue(NOW, 10, oneMinuteLater);
          const advanced = await store.schedules.findActive(ws.a, APP, "digest");
          expect(advanced?.nextRunAt.toISOString()).toBe(minutesFrom(NOW, 1).toISOString());
        }));

      test("claiming twice creates no second run", () =>
        withStore(async ({ store, ws }) => {
          await store.schedules.upsertActive(newSchedule(ws.a));
          await store.schedules.upsertActive(recurring(ws.b, "digest"));
          const first = await store.schedules.claimDue(NOW, 10, oneMinuteLater);
          const second = await store.schedules.claimDue(NOW, 10, oneMinuteLater);
          expect(first).toHaveLength(2);
          expect(second).toEqual([]);
        }));

      test("a run that already exists for the due time is not created again", () =>
        withStore(async ({ store, ws }) => {
          const { row } = await store.schedules.upsertActive(recurring(ws.a, "digest"));
          await store.runs.insertMany([
            appRun(ws.a, {
              handlerKind: "app_job",
              handler: "remind",
              triggerKind: "schedule",
              triggerId: row.id,
              dueAt: row.nextRunAt,
            }),
          ]);
          expect(await store.schedules.claimDue(NOW, 10, oneMinuteLater)).toEqual([]);
          const advanced = await store.schedules.findActive(ws.a, APP, "digest");
          expect(advanced?.nextRunAt.toISOString()).toBe(minutesFrom(NOW, 1).toISOString());
        }));

      test("schedules not yet due are left alone and the limit is kept", () =>
        withStore(async ({ store, ws }) => {
          await store.schedules.upsertActive(
            newSchedule(ws.a, { key: "later", nextRunAt: FAR_FUTURE }),
          );
          await store.schedules.upsertActive(newSchedule(ws.a, { key: "due-1" }));
          await store.schedules.upsertActive(newSchedule(ws.a, { key: "due-2" }));
          const claimed = await store.schedules.claimDue(NOW, 1, oneMinuteLater);
          expect(claimed).toHaveLength(1);
          expect(await store.schedules.findActive(ws.a, APP, "later")).not.toBeNull();
          expect(await store.schedules.countActive(ws.a)).toBe(2);
        }));

      test("only active recurring schedules are listed for reconciling, page by page, once each", () =>
        withStore(async ({ store, ws }) => {
          await store.schedules.upsertActive(newSchedule(ws.a));
          const keys = Array.from({ length: PAGED_ROWS }, (_, index) => `digest-${index}`);
          for (const key of keys) await store.schedules.upsertActive(recurring(ws.a, key));
          await store.schedules.upsertActive(recurring(ws.b, "kept"));
          await store.schedules.upsertActive(recurring(ws.b, "gone"));
          await store.schedules.cancel(ws.b, APP, "gone");

          const listed = await scanEvery((query) => store.schedules.listActiveRecurring(query));
          const mine = listed.filter((row) => row.workspaceId === ws.a || row.workspaceId === ws.b);
          expect(mine.map((row) => row.key).sort()).toEqual([...keys, "kept"].sort());
          expect(new Set(listed.map((row) => row.id)).size).toBe(listed.length);
        }));

      test("the active list is scoped by workspace and app and pages through every row", () =>
        withStore(async ({ store, ws, decodeCursor }) => {
          for (let index = 0; index < PAGED_ROWS; index += 1) {
            const nextRunAt = minutesFrom(NOW, index);
            await store.schedules.upsertActive(newSchedule(ws.a, { key: `k-${index}`, nextRunAt }));
          }
          await store.schedules.upsertActive(newSchedule(ws.a, { app: OTHER_APP, key: "other" }));
          await store.schedules.upsertActive(newSchedule(ws.b, { key: "b" }));

          const keys: string[] = [];
          let cursor: KeysetCursor<string> | null = null;
          do {
            const found = await store.schedules.listActive({
              workspaceId: ws.a,
              apps: [APP],
              cursor,
              limit: PAGE_SIZE,
            });
            keys.push(...found.items.map((row) => row.key));
            cursor = found.nextCursor === null ? null : decodeCursor(found.nextCursor);
            expect(found.hasMore).toBe(cursor !== null);
          } while (cursor !== null);
          expect(keys).toEqual(["k-0", "k-1", "k-2", "k-3", "k-4"]);
        }));
    });

    describe("runs", () => {
      test("the same trigger, app and due time is enqueued once", () =>
        withStore(async ({ store, ws }) => {
          const run = appRun(ws.a);
          const first = await store.queue.enqueue([run]);
          const second = await store.queue.enqueue([run, run]);
          expect(first).toHaveLength(1);
          expect(second).toEqual([]);
          expect(first[0]?.workspaceId).toBe(ws.a);
        }));

      test("a platform run is stored with the platform app and no member", () =>
        withStore(async ({ store, ws }) => {
          const [created] = await store.runs.insertMany([platformRun(ws.a)]);
          expect(created?.app).toBe("platform");
          expect(created?.runAsUserId).toBeNull();
          expect(created?.handler).toBe("notify.deliver");
        }));

      test("begin counts attempts until the run finishes, and finish happens once", () =>
        withStore(async ({ store, ws }) => {
          const [run] = await store.runs.insertMany([appRun(ws.a)]);
          if (run === undefined) throw new Error("no run");
          expect((await store.runs.begin(ws.a, run.id, NOW))?.attempts).toBe(1);
          const second = await store.runs.begin(ws.a, run.id, NOW);
          expect(second?.attempts).toBe(2);
          expect(second?.status).toBe("running");

          const outcome = { status: "failed", errorCode: "not_found" } as const;
          expect(await store.runs.finish(ws.a, run.id, outcome, NOW)).toBe(true);
          expect(await store.runs.finish(ws.a, run.id, outcome, NOW)).toBe(false);
          expect(await store.runs.begin(ws.a, run.id, NOW)).toBeNull();
          const stored = await store.runs.find(ws.a, run.id);
          expect(stored?.status).toBe("failed");
          expect(stored?.lastErrorCode).toBe("not_found");
          expect(stored?.finishedAt?.toISOString()).toBe(NOW.toISOString());
        }));

      test("a run in another workspace cannot be begun, finished or read", () =>
        withStore(async ({ store, ws }) => {
          const [run] = await store.runs.insertMany([appRun(ws.a)]);
          if (run === undefined) throw new Error("no run");
          const outcome = { status: "succeeded", errorCode: null } as const;
          expect(await store.runs.begin(ws.b, run.id, NOW)).toBeNull();
          expect(await store.runs.finish(ws.b, run.id, outcome, NOW)).toBe(false);
          expect(await store.runs.find(ws.b, run.id)).toBeNull();
        }));

      test("dispatch marks a pending run and leaves a started one running", () =>
        withStore(async ({ store, ws }) => {
          const [pending, started] = await store.runs.insertMany([appRun(ws.a), appRun(ws.a)]);
          if (pending === undefined || started === undefined) throw new Error("no runs");
          await store.runs.begin(ws.a, started.id, NOW);
          const refs = [pending, started].map((run) => ({ workspaceId: ws.a, runId: run.id }));
          await store.runs.markDispatched(refs, NOW);
          expect((await store.runs.find(ws.a, pending.id))?.status).toBe("dispatched");
          const stillRunning = await store.runs.find(ws.a, started.id);
          expect(stillRunning?.status).toBe("running");
          expect(stillRunning?.dispatchedAt?.toISOString()).toBe(NOW.toISOString());
        }));

      test("a run with a null input is refused, as Postgres refuses it", () =>
        withStore(async ({ store, ws }) => {
          await expect(store.runs.insertMany([appRun(ws.a, { input: null })])).rejects.toThrow();
        }));

      test("a schedule with a null input is refused, as Postgres refuses it", () =>
        withStore(async ({ store, ws }) => {
          const upsert = store.schedules.upsertActive(newSchedule(ws.a, { input: null }));
          await expect(upsert).rejects.toThrow();
        }));

      test("a failed dispatch moves an unfinished run to the back of the retry order", () =>
        withStore(async ({ store, ws }) => {
          const [first, second] = await store.runs.insertMany([appRun(ws.a), appRun(ws.a)]);
          if (first === undefined || second === undefined) throw new Error("no runs");
          await store.runs.markDispatchFailed([{ workspaceId: ws.a, runId: first.id }], LATE);
          const listed = await store.runs.listUndispatched(FAR_FUTURE, 1_000);
          const ours = listed.filter((run) => run.workspaceId === ws.a).map((run) => run.id);
          expect(ours).toEqual([second.id, first.id]);
        }));

      test("dispatched and running runs gone quiet are listed as lost, and recovered once each", () =>
        withStore(async ({ store, ws }) => {
          const [idle, dispatched, running, done] = await store.runs.insertMany([
            appRun(ws.a),
            appRun(ws.a),
            appRun(ws.a),
            appRun(ws.a),
          ]);
          if (!idle || !dispatched || !running || !done) throw new Error("no runs");
          const refs = [dispatched, running, done].map((run) => ({
            workspaceId: ws.a,
            runId: run.id,
          }));
          await store.runs.markDispatched(refs, NOW);
          await store.runs.begin(ws.a, running.id, NOW);
          await store.runs.finish(ws.a, done.id, { status: "succeeded", errorCode: null }, NOW);

          const lost = (await store.runs.listLost(FAR_FUTURE, 1_000)).filter(
            (run) => run.workspaceId === ws.a,
          );
          expect(lost.map((run) => run.id).sort()).toEqual([dispatched.id, running.id].sort());
          expect(await store.runs.listLost(FAR_PAST, 1_000)).toEqual([]);

          expect(await store.runs.markRecovered(ws.a, dispatched.id, LATE)).toBe(1);
          expect(await store.runs.markRecovered(ws.a, dispatched.id, LATE)).toBe(2);
          expect(await store.runs.markRecovered(ws.a, done.id, LATE)).toBeNull();
          expect(await store.runs.markRecovered(ws.b, running.id, LATE)).toBeNull();
          const beforeLate = await store.runs.listLost(minutesFrom(LATE, -1), 1_000);
          expect(beforeLate.map((run) => run.id)).not.toContain(dispatched.id);
        }));

      test("undispatched runs are listed only past the cutoff", () =>
        withStore(async ({ store, ws }) => {
          const [stale, sent] = await store.runs.insertMany([appRun(ws.a), appRun(ws.a)]);
          if (stale === undefined || sent === undefined) throw new Error("no runs");
          await store.runs.markDispatched([{ workspaceId: ws.a, runId: sent.id }], NOW);
          const past = await store.runs.listUndispatched(FAR_PAST, 100);
          const future = await store.runs.listUndispatched(FAR_FUTURE, 100);
          expect(past.filter((run) => run.workspaceId === ws.a)).toEqual([]);
          expect(future.filter((run) => run.workspaceId === ws.a).map((run) => run.id)).toEqual([
            stale.id,
          ]);
        }));

      test("the run list is scoped by workspace, app and status and pages through every row", () =>
        withStore(async ({ store, ws, decodeCursor }) => {
          const mine = await store.runs.insertMany(
            Array.from({ length: PAGED_ROWS }, () => appRun(ws.a)),
          );
          await store.runs.insertMany([appRun(ws.a, { app: OTHER_APP }), appRun(ws.b)]);
          const [finished] = mine;
          if (finished === undefined) throw new Error("no run");
          const done = { status: "succeeded", errorCode: null } as const;
          await store.runs.finish(ws.a, finished.id, done, NOW);

          const ids = new Set<string>();
          let cursor: KeysetCursor<string> | null = null;
          do {
            const found = await store.runs.list({
              workspaceId: ws.a,
              apps: [APP],
              cursor,
              limit: PAGE_SIZE,
            });
            for (const run of found.items) ids.add(run.id);
            cursor = found.nextCursor === null ? null : decodeCursor(found.nextCursor);
          } while (cursor !== null);
          expect(ids).toEqual(new Set(mine.map((run) => run.id)));

          const succeeded = await store.runs.list({
            workspaceId: ws.a,
            apps: [APP, OTHER_APP],
            statuses: ["succeeded"],
            cursor: null,
            limit: PAGED_ROWS,
          });
          expect(succeeded.items.map((run) => run.id)).toEqual([finished.id]);
        }));

      test("prune removes runs created before the cutoff, at most a batch at a time", () =>
        withStore(async ({ store, ws }) => {
          const runs = await store.runs.insertMany(
            Array.from({ length: PAGED_ROWS }, () => appRun(ws.a)),
          );
          await pruneEvery(store.runs, FAR_PAST);
          for (const run of runs) expect(await store.runs.find(ws.a, run.id)).not.toBeNull();
          expect(await store.runs.prune(FAR_FUTURE, PAGE_SIZE)).toBe(PAGE_SIZE);
          expect(await pruneEvery(store.runs, FAR_FUTURE)).toBeGreaterThanOrEqual(
            PAGED_ROWS - PAGE_SIZE,
          );
          for (const run of runs) expect(await store.runs.find(ws.a, run.id)).toBeNull();
        }));
    });

    describe("events", () => {
      test("an event reads back in its own workspace only, and prunes by time", () =>
        withStore(async ({ store, ws }) => {
          const saved = await store.events.insert({
            workspaceId: ws.a,
            app: APP,
            name: "fixture.changed",
            subject: { app: APP, kind: "probe", id: "p-1" },
            data: { changed: ["title"] },
            actor: { kind: "user", id: USER, userId: USER },
            requestId: "req-contract",
            publisherAudience: "all_members",
            hops: 2,
            occurredAt: NOW,
          });
          const found = await store.events.find(ws.a, saved.id);
          expect(found?.publisherAudience).toBe("all_members");
          expect(found?.hops).toBe(2);
          expect(found?.subject).toEqual({ app: APP, kind: "probe", id: "p-1" });
          expect(found?.data).toEqual({ changed: ["title"] });
          expect(found?.actor).toEqual({ kind: "user", id: USER, userId: USER });
          expect(found?.occurredAt.toISOString()).toBe(NOW.toISOString());
          expect(await store.events.find(ws.b, saved.id)).toBeNull();

          await pruneEvery(store.events, FAR_PAST);
          expect(await store.events.find(ws.a, saved.id)).not.toBeNull();
          expect(await pruneEvery(store.events, FAR_FUTURE)).toBeGreaterThanOrEqual(1);
          expect(await store.events.find(ws.a, saved.id)).toBeNull();
        }));

      test("an event without a subject reads back with none", () =>
        withStore(async ({ store, ws }) => {
          const saved = await store.events.insert({
            workspaceId: ws.a,
            app: APP,
            name: "fixture.changed",
            subject: null,
            data: {},
            actor: { kind: "job", id: "fixture:remind:r-1", userId: USER },
            requestId: "req-contract",
            publisherAudience: "owners_only",
            hops: 0,
            occurredAt: NOW,
          });
          expect((await store.events.find(ws.a, saved.id))?.subject).toBeNull();
        }));
    });
  });
}
