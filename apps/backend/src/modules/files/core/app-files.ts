import { ConflictError, NotFoundError } from "@anbase/errors";
import type { FileContent, FileView, OwnRef, SaveFileInput } from "@khizana/host-sdk";
import { PLATFORM_APP } from "@khizana/shared/host";
import { FILE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import {
  appCanSee,
  FILE_STATUS,
  LIVE_STATUSES,
  requireAccessible,
  requireEditor,
} from "./file-access";
import type { FileUseCaseDeps } from "./file-deps";
import { type FileRecord, type FileRow, toFileRecord } from "./file-repository";
import {
  fileTarget,
  invalid,
  isAccepted,
  recordFull,
  toFileView,
  typeNotAccepted,
} from "./file-rules";
import type { FileStore } from "./file-store";
import type { AppFileUseCases } from "./use-case-types";

export function createAppFileUseCases(deps: FileUseCaseDeps, store: FileStore): AppFileUseCases {
  const { appAccess, files, policy, registry, limits, clock } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock };

  async function writer(ctx: CallContext, app: string): Promise<void> {
    const access = await appAccess.forCaller(ctx);
    requireAccessible(access, app);
    requireEditor(access);
  }

  async function reader(ctx: CallContext, app: string): Promise<void> {
    requireAccessible(await appAccess.forCaller(ctx), app);
  }

  function declaredRecord(app: string, ref: OwnRef): FileRecord {
    if (registry.resourceKind(app, ref.kind) === null) {
      throw invalid("record.kind", "This app declares no such kind.");
    }
    return toFileRecord(ref);
  }

  async function ownFile(ctx: CallContext, app: string, fileId: string): Promise<FileRow | null> {
    const row = await files.find(ctx.workspaceId, fileId);
    return appCanSee(row, app, ctx) ? row : null;
  }

  async function saveFile(ctx: CallContext, app: string, input: SaveFileInput): Promise<FileView> {
    await writer(ctx, app);
    const record = declaredRecord(app, input.record);
    const accept = await policy.acceptedTypes(ctx.workspaceId, app);
    return store.storeNew(ctx, FILE_AUDIT_ACTIONS.saved, { ...input, app, record, accept });
  }

  async function attachFile(
    ctx: CallContext,
    app: string,
    fileId: string,
    ref: OwnRef,
  ): Promise<FileView> {
    await writer(ctx, app);
    const row = await ownFile(ctx, app, fileId);
    if (row === null) throw new NotFoundError();
    const record = declaredRecord(app, ref);
    if (row.status !== FILE_STATUS.staged) {
      throw new ConflictError("This file is already attached.");
    }
    const accept = await policy.acceptedTypes(ctx.workspaceId, app);
    if (!isAccepted(accept ?? [], row.mimeType)) throw typeNotAccepted();

    return runAudited(auditDeps, ctx, {
      action: FILE_AUDIT_ACTIONS.attached,
      app: PLATFORM_APP,
      target: fileTarget(row.id),
      run: async (scope) => {
        const count = await scope.files.countFor(ctx.workspaceId, app, record);
        if (count >= limits.filesPerRecord) throw recordFull(limits.filesPerRecord);
        const attached = await scope.files.attach(ctx.workspaceId, row.id, record, clock());
        if (attached === null) throw new NotFoundError();
        return changed(toFileView(attached, deps.webOrigin), {
          summary: { app, recordKind: record.kind, recordId: record.id },
        });
      },
    });
  }

  async function removeFile(ctx: CallContext, app: string, fileId: string): Promise<void> {
    await writer(ctx, app);
    const row = await ownFile(ctx, app, fileId);
    if (row === null) throw new NotFoundError();

    const runs = await runAudited(auditDeps, ctx, {
      action: FILE_AUDIT_ACTIONS.deleted,
      app: PLATFORM_APP,
      target: fileTarget(row.id),
      run: async (scope) => {
        const deleted = await scope.files.markDeleted(
          ctx.workspaceId,
          [row.id],
          LIVE_STATUSES,
          clock(),
        );
        if (!deleted.length) return unchanged([]);
        const queued = await store.retire(scope, ctx.workspaceId, deleted);
        return changed(queued, { summary: { app, byteSize: row.byteSize } });
      },
    });
    await store.dispatch(runs);
  }

  async function removeAllFor(ctx: CallContext, app: string, ref: OwnRef): Promise<number> {
    await writer(ctx, app);
    const record = toFileRecord(ref);

    const removed = await runAudited(auditDeps, ctx, {
      action: FILE_AUDIT_ACTIONS.deleted,
      app,
      target: record,
      run: async (scope) => {
        const deleted = await scope.files.markDeletedFor(ctx.workspaceId, app, record, clock());
        if (!deleted.length) return unchanged({ count: 0, runs: [] });
        const runs = await store.retire(scope, ctx.workspaceId, deleted);
        return changed({ count: deleted.length, runs }, { summary: { files: deleted.length } });
      },
    });
    await store.dispatch(removed.runs);
    return removed.count;
  }

  async function findAppFile(ctx: CallContext, app: string, fileId: string) {
    await reader(ctx, app);
    const row = await ownFile(ctx, app, fileId);
    return row === null ? null : toFileView(row, deps.webOrigin);
  }

  async function listAppFiles(ctx: CallContext, app: string, ref: OwnRef) {
    await reader(ctx, app);
    const rows = await files.listFor(
      ctx.workspaceId,
      app,
      toFileRecord(ref),
      limits.filesPerRecord,
    );
    return rows.map((row) => toFileView(row, deps.webOrigin));
  }

  async function readAppFile(
    ctx: CallContext,
    app: string,
    fileId: string,
  ): Promise<FileContent | null> {
    await reader(ctx, app);
    const row = await ownFile(ctx, app, fileId);
    if (row === null) return null;
    const object = await deps.objectStore.fetch(row.storageKey);
    if (object === null) return null;
    return { file: toFileView(row, deps.webOrigin), stream: object.stream };
  }

  return {
    saveFile,
    attachFile,
    removeFile,
    removeAllFor,
    findAppFile,
    listAppFiles,
    readAppFile,
  };
}
