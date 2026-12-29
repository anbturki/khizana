import type { ImportRun, ImportRunKey, ImportRunRepository } from "../application/transfer-store";

function id(key: ImportRunKey): string {
  return JSON.stringify([key.workspaceId, key.app, key.importer, key.contentSha256]);
}

export function createMemoryImportRuns(): ImportRunRepository {
  const runs = new Map<string, ImportRun>();
  return {
    async find(key) {
      return runs.get(id(key)) ?? null;
    },
    async save(run) {
      if (runs.has(id(run))) return false;
      runs.set(id(run), run);
      return true;
    },
  };
}
