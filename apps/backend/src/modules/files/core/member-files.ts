import { ConflictError, NotFoundError } from "@anbase/errors";
import type { FileContent, FileView } from "@khizana/host-sdk";
import { PLATFORM_APP } from "@khizana/shared/host";
import { FILE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { AppAccess } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import { FILE_STATUS, memberCanSee, requireAccessible, requireEditor } from "./file-access";
import type { FileUseCaseDeps } from "./file-deps";
import type { FileRow } from "./file-repository";
import { fileTarget, toFileView } from "./file-rules";
import type { FileStore } from "./file-store";
import type { FileUsage, FileUseCases, UploadFileInput } from "./use-case-types";

export function createMemberFileUseCases(deps: FileUseCaseDeps, store: FileStore): FileUseCases {
  const { appAccess, files, policy, limits, logger } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  async function visibleRow(ctx: CallContext, access: AppAccess, fileId: string): Promise<FileRow> {
    const row = await files.find(ctx.workspaceId, fileId);
    const visible = await memberCanSee(deps, ctx, access, row);
    if (!visible || row === null) throw new NotFoundError();
    return row;
  }

  async function uploadFile(ctx: CallContext, input: UploadFileInput): Promise<FileView> {
    const access = await appAccess.forCaller(ctx);
    requireAccessible(access, input.app);
    requireEditor(access);
    const accept = await policy.acceptedTypes(ctx.workspaceId, input.app);
    const { app, name, mimeType, content } = input;
    store.checkUpload({ name, mimeType, accept, byteSize: content.byteSize });
    const bytes = await content.read();
    return store.storeNew(ctx, FILE_AUDIT_ACTIONS.uploaded, {
      app,
      name,
      mimeType,
      bytes,
      record: null,
      accept,
    });
  }

  async function getFile(ctx: CallContext, fileId: string): Promise<FileView> {
    const access = await appAccess.forCaller(ctx);
    return toFileView(await visibleRow(ctx, access, fileId), deps.webOrigin);
  }

  async function readFile(ctx: CallContext, fileId: string): Promise<FileContent> {
    const access = await appAccess.forCaller(ctx);
    const row = await visibleRow(ctx, access, fileId);
    const object = await deps.objectStore.fetch(row.storageKey);
    if (object === null) {
      logger.error({ fileId: row.id, workspaceId: row.workspaceId }, "stored file has no bytes");
      throw new NotFoundError();
    }
    return { file: toFileView(row, deps.webOrigin), stream: object.stream };
  }

  async function deleteFile(ctx: CallContext, fileId: string): Promise<void> {
    const access = await appAccess.forCaller(ctx);
    requireEditor(access);
    const row = await visibleRow(ctx, access, fileId);
    if (row.status === FILE_STATUS.attached) {
      throw new ConflictError("This file belongs to an item; remove it through its app.");
    }

    const runs = await runAudited(auditDeps, ctx, {
      action: FILE_AUDIT_ACTIONS.deleted,
      app: PLATFORM_APP,
      target: fileTarget(row.id),
      run: async (scope) => {
        const deleted = await scope.files.markDeleted(
          ctx.workspaceId,
          [row.id],
          [FILE_STATUS.staged],
          deps.clock(),
        );
        if (!deleted.length) return unchanged([]);
        const queued = await store.retire(scope, ctx.workspaceId, deleted);
        return changed(queued, { summary: { app: row.app, byteSize: row.byteSize } });
      },
    });
    await store.dispatch(runs);
  }

  async function fileUsage(ctx: CallContext): Promise<FileUsage> {
    await appAccess.forCaller(ctx);
    const usedBytes = await deps.usage.used(ctx.workspaceId);
    return { usedBytes, quotaBytes: limits.fileWorkspaceQuotaBytes };
  }

  return { uploadFile, getFile, readFile, deleteFile, fileUsage };
}
