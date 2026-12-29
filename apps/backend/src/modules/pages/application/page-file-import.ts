import { NotFoundError } from "@anbase/errors";
import {
  PAGE_BATCH_LIMITS,
  PAGE_IMPORT_EXTENSIONS,
  PAGE_IMPORT_KINDS,
  type PageConflictMode,
  type PageImportKind,
  PLATFORM_APP,
} from "@khizana/shared/host";
import type { AppFileUseCases } from "../../files/core/use-case-types";
import type { CallContext } from "../../shared/call-context";
import type { PageBatchItem, PageBatchResult } from "./page-batch-use-cases";
import { type PageUseCaseDeps, writeAccess } from "./page-deps";
import { invalid, unsupportedImport } from "./page-rules";
import type { PageUseCases } from "./page-use-cases";

const FILE_FIELD = "fileId";

export interface PageImportFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface PageFileImporter {
  toItems(file: PageImportFile): readonly PageBatchItem[];
}

export type PageFileImporters = Readonly<Record<PageImportKind, PageFileImporter>>;

export interface PageFileImportDeps {
  readonly membership: PageUseCaseDeps["membership"];
  readonly files: Pick<AppFileUseCases, "readAppFile" | "removeFile">;
  readonly pages: Pick<PageUseCases, "createPages">;
  readonly importers: PageFileImporters;
}

export interface PageFileImportInput {
  /** A file the caller staged with platform_upload_file. */
  readonly fileId: string;
  readonly parentId: string;
  readonly onConflict?: PageConflictMode;
}

function kindOf(name: string): PageImportKind | null {
  const lower = name.toLowerCase();
  const endsWith = (ending: string) => lower.endsWith(ending);
  return PAGE_IMPORT_KINDS.find((kind) => PAGE_IMPORT_EXTENSIONS[kind].some(endsWith)) ?? null;
}

function tooLarge() {
  const max = PAGE_BATCH_LIMITS.importFileMaxBytes;
  return invalid(FILE_FIELD, `An imported file is at most ${max} bytes.`);
}

/** Counts the bytes as they arrive, so a file is cut off at the cap whatever its row says. */
async function boundedBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > PAGE_BATCH_LIMITS.importFileMaxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

export function createPageFileImport(deps: PageFileImportDeps) {
  async function importPageFile(
    ctx: CallContext,
    input: PageFileImportInput,
  ): Promise<PageBatchResult> {
    await writeAccess(deps, ctx);
    const content = await deps.files.readAppFile(ctx, PLATFORM_APP, input.fileId);
    if (content === null || content.file.record !== null) {
      await content?.stream.cancel();
      throw new NotFoundError();
    }
    const kind = kindOf(content.file.name);
    if (kind === null) {
      await content.stream.cancel();
      throw unsupportedImport();
    }
    const bytes = await boundedBytes(content.stream);
    const items = deps.importers[kind].toItems({ name: content.file.name, bytes });
    const result = await deps.pages.createPages(ctx, {
      parentId: input.parentId,
      items,
      onConflict: input.onConflict,
    });
    if (result.failed === 0) await deps.files.removeFile(ctx, PLATFORM_APP, input.fileId);
    return result;
  }

  return { importPageFile };
}

export type PageFileImport = ReturnType<typeof createPageFileImport>;
