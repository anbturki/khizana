import type { FileView } from "@khizana/host-sdk";
import { type JobRunTrigger, PLATFORM_APP, type PlatformJob } from "@khizana/shared/host";
import type { FILE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import { NO_RUN_INPUT } from "../../jobs/core/job-rules";
import type { NewPlatformRun, RunRef } from "../../jobs/core/use-case-types";
import type { CallContext } from "../../shared/call-context";
import { FILE_STATUS, uploaderOf } from "./file-access";
import type { FileUseCaseDeps } from "./file-deps";
import type { FileRecord, FileRow, FileTxScope, NewFile } from "./file-repository";
import {
  checkedName,
  fileTarget,
  invalid,
  isAccepted,
  mediaTypeEssence,
  quotaExceeded,
  recordFull,
  sha256Hex,
  storageKey,
  toFileView,
  tooLarge,
  typeNotAccepted,
  uploadExpired,
} from "./file-rules";

export const FILES_PURGE = "files.purge" satisfies PlatformJob;
const HOST_TRIGGER = "host" satisfies JobRunTrigger;

export interface UploadCheck {
  readonly name: string;
  readonly mimeType: string;
  readonly accept: readonly string[] | null;
  readonly byteSize: number;
}

export interface StoreFileInput {
  readonly app: string;
  readonly record: FileRecord | null;
  readonly name: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  /** Null when the app takes no files at all. */
  readonly accept: readonly string[] | null;
}

type StoreAction = typeof FILE_AUDIT_ACTIONS.uploaded | typeof FILE_AUDIT_ACTIONS.saved;

function purgeRun(row: FileRow, dueAt: Date): NewPlatformRun {
  return {
    workspaceId: row.workspaceId,
    triggerKind: HOST_TRIGGER,
    triggerId: row.id,
    dueAt,
    input: NO_RUN_INPUT,
    handlerKind: PLATFORM_APP,
    handler: FILES_PURGE,
  };
}

export function createFileStore(deps: FileUseCaseDeps) {
  const { objectStore, limits, clock, logger } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock };

  /** Every check that needs no bytes, so a caller can run it before reading them. */
  function checkUpload(input: UploadCheck) {
    const name = checkedName(input.name, limits.fileNameChars);
    const mimeType = mediaTypeEssence(input.mimeType);
    const accepted = mimeType !== null && isAccepted(input.accept ?? [], mimeType);
    if (!accepted) throw typeNotAccepted();
    if (!input.byteSize) throw invalid("bytes", "The file is empty.");
    if (input.byteSize > limits.fileMaxBytes) throw tooLarge(limits.fileMaxBytes);
    return { name, mimeType };
  }

  /** Releases the files' bytes from the quota and queues their purge; the caller dispatches. */
  async function retire(
    scope: FileTxScope,
    workspaceId: string,
    rows: readonly FileRow[],
  ): Promise<readonly RunRef[]> {
    if (!rows.length) return [];
    const bytes = rows.reduce((sum, row) => sum + row.byteSize, 0);
    await scope.usage.release(workspaceId, bytes);
    const dueAt = clock();
    return scope.runs.enqueue(rows.map((row) => purgeRun(row, dueAt)));
  }

  /** The tick re-dispatches a queued run, so a failed dispatch only delays the purge. */
  async function dispatch(runs: readonly RunRef[]): Promise<void> {
    if (!runs.length) return;
    try {
      await deps.dispatcher.dispatch(runs);
    } catch (error) {
      logger.warn(
        { err: error, runs: runs.length },
        "file purge dispatch failed; the tick retries",
      );
    }
  }

  async function dropPending(row: FileRow): Promise<void> {
    const runs = await deps.uow.run(async (scope) => {
      const dropped = await scope.files.markDeleted(
        row.workspaceId,
        [row.id],
        [FILE_STATUS.pending],
        clock(),
      );
      return retire(scope, row.workspaceId, dropped);
    });
    await dispatch(runs);
  }

  async function putBytes(row: FileRow, bytes: Uint8Array): Promise<void> {
    try {
      await objectStore.put(row.storageKey, bytes, row.mimeType);
    } catch (error) {
      await dropPending(row);
      throw error;
    }
  }

  async function reservePending(
    scope: FileTxScope,
    ctx: CallContext,
    input: StoreFileInput,
    file: Pick<NewFile, "id" | "name" | "mimeType" | "byteSize">,
  ): Promise<FileRow> {
    if (input.record !== null) {
      const count = await scope.files.countFor(ctx.workspaceId, input.app, input.record);
      if (count >= limits.filesPerRecord) throw recordFull(limits.filesPerRecord);
    }
    const quota = limits.fileWorkspaceQuotaBytes;
    const reserved = await scope.usage.reserve(ctx.workspaceId, file.byteSize, quota);
    if (!reserved) throw quotaExceeded(quota);
    return scope.files.insertPending({
      ...file,
      workspaceId: ctx.workspaceId,
      app: input.app,
      record: input.record,
      storageKey: storageKey(ctx.workspaceId, input.app, file.id),
      uploadedBy: uploaderOf(ctx.actor),
    });
  }

  /**
   * Metadata first, then bytes: the object store cannot list, so a crash between the two leaves
   * a pending row the sweep finds, never an object nothing points at.
   */
  async function storeNew(
    ctx: CallContext,
    action: StoreAction,
    input: StoreFileInput,
  ): Promise<FileView> {
    const { name, mimeType } = checkUpload({ ...input, byteSize: input.bytes.byteLength });
    const file = { id: crypto.randomUUID(), name, mimeType, byteSize: input.bytes.byteLength };
    const work = { action, app: PLATFORM_APP, target: fileTarget(file.id) };

    // The success row is written with the stored file below; this step only records a refusal.
    const pending = await runAudited(auditDeps, ctx, {
      ...work,
      run: async (scope) => unchanged(await reservePending(scope, ctx, input, file)),
    });

    await putBytes(pending, input.bytes);
    const sha256 = await sha256Hex(input.bytes);

    return runAudited(auditDeps, ctx, {
      ...work,
      run: async (scope) => {
        const stored = await scope.files.markStored(ctx.workspaceId, file.id, sha256, clock());
        if (stored === null) throw uploadExpired();
        return changed(toFileView(stored, deps.webOrigin), {
          summary: {
            app: input.app,
            name,
            mimeType,
            byteSize: file.byteSize,
            status: stored.status,
          },
        });
      },
    });
  }

  return { checkUpload, storeNew, retire, dispatch };
}

export type FileStore = ReturnType<typeof createFileStore>;
