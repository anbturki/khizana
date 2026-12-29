import type { ObjectStore } from "@anbase/storage";
import type { JsonValue } from "@khizana/host-sdk";
import type { DataFile } from "../../data-transfer/application/transfer-use-cases";
import type { FileRepository, FileRow } from "../../files/core/file-repository";
import type { CallContext } from "../../shared/call-context";
import type { BackupObject } from "./backup-target";
import type { ExportCatalog, ExportRef } from "./export-catalog";

export interface SnapshotSources {
  readonly exports: ExportCatalog;
  readonly exportData: (ctx: CallContext, app: string, transfer: string) => Promise<DataFile>;
  readonly files: Pick<FileRepository, "listStored">;
  readonly objectStore: Pick<ObjectStore, "fetch">;
  readonly filePageSize: number;
}

export type EmitObject = (object: BackupObject) => Promise<void>;

const JSON_TYPE = "application/json";
const MANIFEST_PATH = "manifest.json";
const MANIFEST_FORMAT = "khizana.backup";
const MANIFEST_VERSION = 1;
const encoder = new TextEncoder();

function jsonObject(path: string, value: unknown): BackupObject {
  return { path, bytes: encoder.encode(JSON.stringify(value)), contentType: JSON_TYPE };
}

function exportPath(ref: ExportRef): string {
  return `data/${ref.app}/${ref.transfer}.json`;
}

function filePath(row: FileRow): string {
  return `files/${row.id}`;
}

function fileEntry(row: FileRow, stored: boolean): JsonValue {
  return {
    id: row.id,
    app: row.app,
    name: row.name,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    sha256: row.sha256,
    record: row.record === null ? null : { kind: row.record.kind, id: row.record.id },
    path: stored ? filePath(row) : null,
  };
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** One item at a time, in order, so only one object is in memory at once. */
function sequentially<T, R>(items: readonly T[], step: (item: T) => Promise<R>): Promise<R[]> {
  return items.reduce<Promise<R[]>>(
    async (done, item) => [...(await done), await step(item)],
    Promise.resolve([]),
  );
}

/**
 * Hands every object of one workspace snapshot to `emit`: each app export through the export use
 * case, each stored upload, then a manifest naming them all.
 */
export async function emitSnapshot(
  sources: SnapshotSources,
  ctx: CallContext,
  createdAt: Date,
  emit: EmitObject,
): Promise<void> {
  const exports = await sequentially(await sources.exports.list(ctx), async (ref) => {
    const file = await sources.exportData(ctx, ref.app, ref.transfer);
    const path = exportPath(ref);
    await emit(jsonObject(path, file));
    return { app: ref.app, transfer: ref.transfer, items: file.items.length, path };
  });

  async function emitFile(row: FileRow): Promise<JsonValue> {
    const stored = await sources.objectStore.fetch(row.storageKey);
    if (stored === null) return fileEntry(row, false);
    await emit({
      path: filePath(row),
      bytes: await readAll(stored.stream),
      contentType: row.mimeType,
    });
    return fileEntry(row, true);
  }

  async function emitFilesAfter(afterId: string | null): Promise<JsonValue[]> {
    const page = await sources.files.listStored(ctx.workspaceId, afterId, sources.filePageSize);
    const entries = await sequentially(page, emitFile);
    const last = page.at(-1);
    if (last === undefined || page.length < sources.filePageSize) return entries;
    return [...entries, ...(await emitFilesAfter(last.id))];
  }

  const files = await emitFilesAfter(null);
  await emit(
    jsonObject(MANIFEST_PATH, {
      format: MANIFEST_FORMAT,
      version: MANIFEST_VERSION,
      workspaceId: ctx.workspaceId,
      createdAt: createdAt.toISOString(),
      exports,
      files,
    }),
  );
}
