import type { FileStatus } from "@khizana/shared/host";
import { FILE_STATUS, LIVE_STATUSES } from "../core/file-access";
import type {
  FileRecord,
  FileRepository,
  FileRow,
  FileUsageRepository,
} from "../core/file-repository";

export interface MemoryFileStore {
  readonly files: FileRepository;
  readonly usage: FileUsageRepository;
  rows(): readonly FileRow[];
}

const STORED_STATUSES: readonly FileStatus[] = [FILE_STATUS.staged, FILE_STATUS.attached];

function sameRecord(row: FileRow, app: string, record: FileRecord): boolean {
  const recordMatches = row.record?.kind === record.kind && row.record?.id === record.id;
  return row.app === app && recordMatches;
}

function isAttachedTo(row: FileRow, workspaceId: string, app: string, record: FileRecord) {
  const inWorkspace = row.workspaceId === workspaceId;
  return inWorkspace && row.status === FILE_STATUS.attached && sameRecord(row, app, record);
}

function byCreation(left: FileRow, right: FileRow): number {
  const byTime = left.createdAt.getTime() - right.createdAt.getTime();
  return byTime === 0 ? left.id.localeCompare(right.id) : byTime;
}

function isExpired(row: FileRow, pendingBefore: Date, stagedBefore: Date): boolean {
  if (row.status === FILE_STATUS.pending) return row.updatedAt < pendingBefore;
  if (row.status === FILE_STATUS.staged) return row.updatedAt < stagedBefore;
  return false;
}

/** Mirrors the Postgres adapter; every write applies at once, there is no rollback. */
export function createMemoryFileStore(clock: () => Date = () => new Date()): MemoryFileStore {
  const byKey = new Map<string, FileRow>();
  const usedBytes = new Map<string, number>();
  const key = (workspaceId: string, id: string) => `${workspaceId} ${id}`;

  function update(row: FileRow, patch: Partial<FileRow>): FileRow {
    const next: FileRow = { ...row, ...patch };
    byKey.set(key(row.workspaceId, row.id), next);
    return next;
  }

  function inStatus(workspaceId: string, id: string, statuses: readonly FileStatus[]) {
    const row = byKey.get(key(workspaceId, id));
    if (row === undefined || !statuses.includes(row.status)) return null;
    return row;
  }

  const files: FileRepository = {
    async insertPending(file) {
      const now = clock();
      const row: FileRow = {
        ...file,
        status: FILE_STATUS.pending,
        sha256: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        purgedAt: null,
      };
      byKey.set(key(file.workspaceId, file.id), row);
      return row;
    },
    async markStored(workspaceId, id, sha256, at) {
      const row = inStatus(workspaceId, id, [FILE_STATUS.pending]);
      if (row === null) return null;
      const status = row.record === null ? FILE_STATUS.staged : FILE_STATUS.attached;
      return update(row, { status, sha256, updatedAt: at });
    },
    async find(workspaceId, id) {
      return byKey.get(key(workspaceId, id)) ?? null;
    },
    async listFor(workspaceId, app, record, limit) {
      const attached = [...byKey.values()].filter((row) =>
        isAttachedTo(row, workspaceId, app, record),
      );
      return attached.sort(byCreation).slice(0, limit);
    },
    async countFor(workspaceId, app, record) {
      return [...byKey.values()].filter((row) => isAttachedTo(row, workspaceId, app, record))
        .length;
    },
    async attach(workspaceId, id, record, at) {
      const row = inStatus(workspaceId, id, [FILE_STATUS.staged]);
      if (row === null) return null;
      return update(row, { status: FILE_STATUS.attached, record, updatedAt: at });
    },
    async markDeleted(workspaceId, ids, from, at) {
      const deleted: FileRow[] = [];
      for (const id of ids) {
        const row = inStatus(workspaceId, id, from);
        if (row === null || row.status === FILE_STATUS.deleted) continue;
        deleted.push(update(row, { status: FILE_STATUS.deleted, deletedAt: at, updatedAt: at }));
      }
      return deleted;
    },
    async markDeletedFor(workspaceId, app, record, at) {
      const attached = [...byKey.values()].filter((row) =>
        isAttachedTo(row, workspaceId, app, record),
      );
      return files.markDeleted(
        workspaceId,
        attached.map((row) => row.id),
        [FILE_STATUS.attached],
        at,
      );
    },
    async markDeletedBatchForApp(workspaceId, app, at, limit) {
      const ids = [...byKey.values()]
        .filter((row) => row.workspaceId === workspaceId && row.app === app)
        .filter((row) => row.status !== FILE_STATUS.deleted)
        .slice(0, limit)
        .map((row) => row.id);
      return files.markDeleted(workspaceId, ids, LIVE_STATUSES, at);
    },
    async listStored(workspaceId, afterId, limit) {
      const stored = [...byKey.values()].filter(
        (row) =>
          row.workspaceId === workspaceId &&
          STORED_STATUSES.includes(row.status) &&
          (afterId === null || row.id > afterId),
      );
      stored.sort((left, right) => left.id.localeCompare(right.id));
      return stored.slice(0, limit);
    },
    async listExpired({ pendingBefore, stagedBefore }, limit) {
      const expired = [...byKey.values()].filter((row) =>
        isExpired(row, pendingBefore, stagedBefore),
      );
      expired.sort((left, right) => left.updatedAt.getTime() - right.updatedAt.getTime());
      return expired.slice(0, limit);
    },
    async markPurged(workspaceId, id, at) {
      const row = inStatus(workspaceId, id, [FILE_STATUS.deleted]);
      if (row === null || row.purgedAt !== null) return false;
      update(row, { purgedAt: at });
      return true;
    },
  };

  const usage: FileUsageRepository = {
    async reserve(workspaceId, bytes, quota) {
      const next = (usedBytes.get(workspaceId) ?? 0) + bytes;
      if (next > quota) return false;
      usedBytes.set(workspaceId, next);
      return true;
    },
    async release(workspaceId, bytes) {
      const next = (usedBytes.get(workspaceId) ?? 0) - bytes;
      usedBytes.set(workspaceId, Math.max(next, 0));
    },
    async used(workspaceId) {
      return usedBytes.get(workspaceId) ?? 0;
    },
  };

  return { files, usage, rows: () => [...byKey.values()] };
}
