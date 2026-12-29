import type { FinishedRunStatus } from "@khizana/shared/host";
import type { PlatformRun, RunOutcome, RunRef } from "../../jobs/core/use-case-types";
import type { AppDataScope } from "../../shared/app-data-purger";
import { FILE_STATUS } from "./file-access";
import type { FileUseCaseDeps } from "./file-deps";
import type { FileRow } from "./file-repository";
import type { FileStore } from "./file-store";
import type { FileMaintenance } from "./use-case-types";

const RUN_STATUS = {
  succeeded: "succeeded",
  skipped: "skipped",
} as const satisfies Record<string, FinishedRunStatus>;
export const PURGE_SKIP_CODES = {
  missing: "files.not_found",
  live: "files.not_deleted",
} as const;
const SWEPT_STATUSES = [FILE_STATUS.pending, FILE_STATUS.staged] as const;

function byWorkspace(rows: readonly FileRow[]): ReadonlyMap<string, readonly string[]> {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const ids = grouped.get(row.workspaceId) ?? [];
    ids.push(row.id);
    grouped.set(row.workspaceId, ids);
  }
  return grouped;
}

/** Driven by the durable runtime, never by a caller: it acts as no member and writes no audit row. */
export function createFileMaintenance(deps: FileUseCaseDeps, store: FileStore): FileMaintenance {
  const { files, limits, clock } = deps;

  async function sweepExpired(now: Date): Promise<number> {
    const cutoffs = {
      pendingBefore: new Date(now.getTime() - limits.filePendingTtlMs),
      stagedBefore: new Date(now.getTime() - limits.fileStagedTtlMs),
    };
    const expired = await files.listExpired(cutoffs, limits.ticksClaimLimit);
    if (!expired.length) return 0;

    const swept = await deps.uow.run(async (scope) => {
      let count = 0;
      const runs: RunRef[] = [];
      for (const [workspaceId, ids] of byWorkspace(expired)) {
        const deleted = await scope.files.markDeleted(workspaceId, ids, SWEPT_STATUSES, now);
        count += deleted.length;
        runs.push(...(await store.retire(scope, workspaceId, deleted)));
      }
      return { count, runs };
    });
    await store.dispatch(swept.runs);
    return swept.count;
  }

  async function retireForApp(scope: AppDataScope, limit: number, now: Date): Promise<number> {
    const retired = await deps.uow.run(async (tx) => {
      const deleted = await tx.files.markDeletedBatchForApp(
        scope.workspaceId,
        scope.app,
        now,
        limit,
      );
      const runs = await store.retire(tx, scope.workspaceId, deleted);
      return { count: deleted.length, runs };
    });
    await store.dispatch(retired.runs);
    return retired.count;
  }

  /** Idempotent: a retry after the bytes are gone still succeeds. */
  async function purgeFile(run: PlatformRun): Promise<RunOutcome> {
    const row = await files.find(run.workspaceId, run.triggerId);
    if (row === null) return { status: RUN_STATUS.skipped, errorCode: PURGE_SKIP_CODES.missing };
    if (row.status !== FILE_STATUS.deleted) {
      return { status: RUN_STATUS.skipped, errorCode: PURGE_SKIP_CODES.live };
    }
    if (row.purgedAt === null) {
      await deps.objectStore.remove(row.storageKey);
      await files.markPurged(row.workspaceId, row.id, clock());
    }
    return { status: RUN_STATUS.succeeded, errorCode: null };
  }

  return { sweepExpired, retireForApp, purgeFile };
}
