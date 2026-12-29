import { appRecord, type HostDbExecutor } from "@khizana/db/host";
import { and, asc, count, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type {
  RecordCollection,
  RecordKey,
  RecordRepository,
  StoredRecord,
} from "../application/record-store";

function collectionMatch(c: RecordCollection) {
  return and(
    eq(appRecord.workspaceId, c.workspaceId),
    eq(appRecord.app, c.app),
    eq(appRecord.collection, c.collection),
    eq(appRecord.scope, c.scope),
    eq(appRecord.ownerId, c.ownerId),
  );
}

function appMatch(workspaceId: string, app: string) {
  return and(eq(appRecord.workspaceId, workspaceId), eq(appRecord.app, app));
}

function keyMatch(key: RecordKey) {
  return and(collectionMatch(key), eq(appRecord.id, key.id));
}

function toStored(row: typeof appRecord.$inferSelect): StoredRecord {
  const { createdAt: _created, ...record } = row;
  return { ...record, data: z.json().parse(record.data) };
}

export function createDrizzleRecords(exec: HostDbExecutor): RecordRepository {
  return {
    async find(key) {
      const [row] = await exec.select().from(appRecord).where(keyMatch(key)).limit(1);
      return row ? toStored(row) : null;
    },

    async write(key, data, expectedVersion, now) {
      const values = { ...key, data, version: 1, updatedAt: now };
      const [row] = await write(exec, key, values, expectedVersion, now);
      return row ? toStored(row) : null;
    },

    async remove(key, expectedVersion) {
      const where =
        expectedVersion === undefined
          ? keyMatch(key)
          : and(keyMatch(key), eq(appRecord.version, expectedVersion));
      const rows = await exec.delete(appRecord).where(where).returning({ id: appRecord.id });
      return rows.length === 1;
    },

    async countForApp(workspaceId, app) {
      const [row] = await exec
        .select({ total: count() })
        .from(appRecord)
        .where(appMatch(workspaceId, app));
      return row?.total ?? 0;
    },

    // Postgres DELETE takes no LIMIT; an id shared by two collections goes in the same batch.
    async removeBatchForApp(workspaceId, app, limit) {
      const batch = await exec
        .select({ id: appRecord.id })
        .from(appRecord)
        .where(appMatch(workspaceId, app))
        .limit(limit);
      if (!batch.length) return 0;
      const ids = batch.map((row) => row.id);
      const removed = await exec
        .delete(appRecord)
        .where(and(appMatch(workspaceId, app), inArray(appRecord.id, ids)))
        .returning({ id: appRecord.id });
      return removed.length;
    },

    async list(collection, limit, after) {
      const where =
        after === undefined
          ? collectionMatch(collection)
          : and(collectionMatch(collection), gt(appRecord.id, after));
      const rows = await exec
        .select()
        .from(appRecord)
        .where(where)
        .orderBy(asc(appRecord.id))
        .limit(limit);
      return rows.map(toStored);
    },
  };
}

function write(
  exec: HostDbExecutor,
  key: RecordKey,
  values: typeof appRecord.$inferInsert,
  expectedVersion: number | undefined,
  now: Date,
) {
  if (expectedVersion === undefined) {
    return exec
      .insert(appRecord)
      .values(values)
      .onConflictDoUpdate({
        target: [
          appRecord.workspaceId,
          appRecord.app,
          appRecord.collection,
          appRecord.scope,
          appRecord.ownerId,
          appRecord.id,
        ],
        set: { data: values.data, version: sql`${appRecord.version} + 1`, updatedAt: now },
      })
      .returning();
  }
  if (expectedVersion === 0) {
    return exec.insert(appRecord).values(values).onConflictDoNothing().returning();
  }
  return exec
    .update(appRecord)
    .set({ data: values.data, version: expectedVersion + 1, updatedAt: now })
    .where(and(keyMatch(key), eq(appRecord.version, expectedVersion)))
    .returning();
}
