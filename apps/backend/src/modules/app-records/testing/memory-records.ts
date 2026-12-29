import type {
  RecordCollection,
  RecordKey,
  RecordRepository,
  StoredRecord,
} from "../application/record-store";

function idOf(key: RecordKey): string {
  return JSON.stringify([key.workspaceId, key.app, key.collection, key.scope, key.ownerId, key.id]);
}

function inCollection(c: RecordCollection, key: RecordKey): boolean {
  return (
    key.workspaceId === c.workspaceId &&
    key.app === c.app &&
    key.collection === c.collection &&
    key.scope === c.scope &&
    key.ownerId === c.ownerId
  );
}

export function createMemoryRecords(): RecordRepository {
  const rows = new Map<string, StoredRecord>();
  return {
    async find(key) {
      return rows.get(idOf(key)) ?? null;
    },
    async write(key, data, expectedVersion, now) {
      const current = rows.get(idOf(key));
      const currentVersion = current?.version ?? 0;
      if (expectedVersion !== undefined && expectedVersion !== currentVersion) return null;
      const stored: StoredRecord = { ...key, data, version: currentVersion + 1, updatedAt: now };
      rows.set(idOf(key), stored);
      return stored;
    },
    async remove(key, expectedVersion) {
      const current = rows.get(idOf(key));
      if (expectedVersion !== undefined && current?.version !== expectedVersion) return false;
      return rows.delete(idOf(key));
    },
    async countForApp(workspaceId, app) {
      return [...rows.values()].filter((row) => row.workspaceId === workspaceId && row.app === app)
        .length;
    },
    async removeBatchForApp(workspaceId, app, limit) {
      const batch = [...rows.entries()]
        .filter(([, row]) => row.workspaceId === workspaceId && row.app === app)
        .slice(0, limit);
      for (const [key] of batch) rows.delete(key);
      return batch.length;
    },
    async list(collection, limit, after) {
      return [...rows.values()]
        .filter((row) => inCollection(collection, row) && (after === undefined || row.id > after))
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .slice(0, limit);
    },
  };
}
