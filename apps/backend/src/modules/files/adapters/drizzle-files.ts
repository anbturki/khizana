import { file, fileUsage, type HostDbExecutor } from "@khizana/db/host";
import type { FileStatus } from "@khizana/shared/host";
import { and, asc, eq, gt, inArray, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { FILE_STATUS, LIVE_STATUSES } from "../core/file-access";
import type {
  FileRecord,
  FileRepository,
  FileRow,
  FileUsageRepository,
} from "../core/file-repository";

type FileDbRow = typeof file.$inferSelect;

// The id column is a uuid: any other string would be a Postgres error, not a missing file.
const storedFileId = z.guid();

const STORED_STATUSES = [FILE_STATUS.staged, FILE_STATUS.attached];

function isStoredId(id: string): boolean {
  return storedFileId.safeParse(id).success;
}

function recordOf(row: FileDbRow): FileRecord | null {
  if (row.recordKind === null || row.recordId === null) return null;
  return { kind: row.recordKind, id: row.recordId };
}

function toFileRow(row: FileDbRow): FileRow {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    app: row.app,
    record: recordOf(row),
    name: row.name,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    storageKey: row.storageKey,
    uploadedBy: row.uploadedBy,
    status: row.status,
    sha256: row.sha256,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    purgedAt: row.purgedAt,
  };
}

function one(rows: readonly FileDbRow[]): FileRow | null {
  const [row] = rows;
  return row === undefined ? null : toFileRow(row);
}

function isFile(workspaceId: string, id: string): SQL | undefined {
  return and(eq(file.workspaceId, workspaceId), eq(file.id, id));
}

function attachedTo(workspaceId: string, app: string, record: FileRecord): SQL | undefined {
  return and(
    eq(file.workspaceId, workspaceId),
    eq(file.app, app),
    eq(file.recordKind, record.kind),
    eq(file.recordId, record.id),
    eq(file.status, FILE_STATUS.attached),
  );
}

function deletedSet(at: Date) {
  return { status: FILE_STATUS.deleted, deletedAt: at, updatedAt: at };
}

export function createDrizzleFileRepository(exec: HostDbExecutor): FileRepository {
  const repository: FileRepository = {
    async insertPending(input) {
      const [row] = await exec
        .insert(file)
        .values({
          id: input.id,
          workspaceId: input.workspaceId,
          app: input.app,
          status: FILE_STATUS.pending,
          recordKind: input.record?.kind ?? null,
          recordId: input.record?.id ?? null,
          name: input.name,
          mimeType: input.mimeType,
          byteSize: input.byteSize,
          storageKey: input.storageKey,
          uploadedBy: input.uploadedBy,
        })
        .returning();
      if (row === undefined) throw new Error("file insert returned no row");
      return toFileRow(row);
    },

    async markStored(workspaceId, id, sha256, at) {
      const pending = await repository.find(workspaceId, id);
      if (pending === null || pending.status !== FILE_STATUS.pending) return null;
      const attaches = pending.record !== null;
      const status = attaches ? FILE_STATUS.attached : FILE_STATUS.staged;
      const rows = await exec
        .update(file)
        .set({ status, sha256, updatedAt: at, attachedAt: attaches ? at : null })
        .where(and(isFile(workspaceId, id), eq(file.status, FILE_STATUS.pending)))
        .returning();
      return one(rows);
    },

    async find(workspaceId, id) {
      if (!isStoredId(id)) return null;
      return one(await exec.select().from(file).where(isFile(workspaceId, id)).limit(1));
    },

    async listFor(workspaceId, app, record, limit) {
      const rows = await exec
        .select()
        .from(file)
        .where(attachedTo(workspaceId, app, record))
        .orderBy(asc(file.createdAt), asc(file.id))
        .limit(limit);
      return rows.map(toFileRow);
    },

    async countFor(workspaceId, app, record) {
      return exec.$count(file, attachedTo(workspaceId, app, record));
    },

    async attach(workspaceId, id, record, at) {
      if (!isStoredId(id)) return null;
      const rows = await exec
        .update(file)
        .set({
          status: FILE_STATUS.attached,
          recordKind: record.kind,
          recordId: record.id,
          attachedAt: at,
          updatedAt: at,
        })
        .where(and(isFile(workspaceId, id), eq(file.status, FILE_STATUS.staged)))
        .returning();
      return one(rows);
    },

    async markDeleted(workspaceId, ids, from, at) {
      const storedIds = ids.filter(isStoredId);
      const live = from.filter((status: FileStatus) => status !== FILE_STATUS.deleted);
      if (!storedIds.length || !live.length) return [];
      const rows = await exec
        .update(file)
        .set(deletedSet(at))
        .where(
          and(
            eq(file.workspaceId, workspaceId),
            inArray(file.id, storedIds),
            inArray(file.status, live),
          ),
        )
        .returning();
      return rows.map(toFileRow);
    },

    async markDeletedFor(workspaceId, app, record, at) {
      const rows = await exec
        .update(file)
        .set(deletedSet(at))
        .where(attachedTo(workspaceId, app, record))
        .returning();
      return rows.map(toFileRow);
    },

    async markDeletedBatchForApp(workspaceId, app, at, limit) {
      const batch = await exec
        .select({ id: file.id })
        .from(file)
        .where(
          and(
            eq(file.workspaceId, workspaceId),
            eq(file.app, app),
            inArray(file.status, LIVE_STATUSES),
          ),
        )
        .limit(limit);
      const ids = batch.map((row) => row.id);
      return repository.markDeleted(workspaceId, ids, LIVE_STATUSES, at);
    },

    async listStored(workspaceId, afterId, limit) {
      const after = afterId === null ? undefined : gt(file.id, afterId);
      const rows = await exec
        .select()
        .from(file)
        .where(and(eq(file.workspaceId, workspaceId), inArray(file.status, STORED_STATUSES), after))
        .orderBy(asc(file.id))
        .limit(limit);
      return rows.map(toFileRow);
    },

    async listExpired({ pendingBefore, stagedBefore }, limit) {
      const rows = await exec
        .select()
        .from(file)
        .where(
          or(
            and(eq(file.status, FILE_STATUS.pending), lt(file.updatedAt, pendingBefore)),
            and(eq(file.status, FILE_STATUS.staged), lt(file.updatedAt, stagedBefore)),
          ),
        )
        .orderBy(asc(file.updatedAt), asc(file.id))
        .limit(limit);
      return rows.map(toFileRow);
    },

    async markPurged(workspaceId, id, at) {
      if (!isStoredId(id)) return false;
      const rows = await exec
        .update(file)
        .set({ purgedAt: at })
        .where(
          and(isFile(workspaceId, id), eq(file.status, FILE_STATUS.deleted), isNull(file.purgedAt)),
        )
        .returning({ id: file.id });
      return rows.length > 0;
    },
  };
  return repository;
}

export function createDrizzleFileUsageRepository(exec: HostDbExecutor): FileUsageRepository {
  return {
    async reserve(workspaceId, bytes, quota) {
      if (bytes > quota) return false;
      const grown = sql`${fileUsage.usedBytes} + ${bytes}`;
      const rows = await exec
        .insert(fileUsage)
        .values({ workspaceId, usedBytes: bytes })
        .onConflictDoUpdate({
          target: fileUsage.workspaceId,
          set: { usedBytes: grown, updatedAt: sql`now()` },
          setWhere: sql`${grown} <= ${quota}`,
        })
        .returning({ workspaceId: fileUsage.workspaceId });
      return rows.length > 0;
    },

    async release(workspaceId, bytes) {
      await exec
        .update(fileUsage)
        .set({ usedBytes: sql`greatest(${fileUsage.usedBytes} - ${bytes}, 0)` })
        .where(eq(fileUsage.workspaceId, workspaceId));
    },

    async used(workspaceId) {
      const [row] = await exec
        .select({ usedBytes: fileUsage.usedBytes })
        .from(fileUsage)
        .where(eq(fileUsage.workspaceId, workspaceId))
        .limit(1);
      return row?.usedBytes ?? 0;
    },
  };
}
