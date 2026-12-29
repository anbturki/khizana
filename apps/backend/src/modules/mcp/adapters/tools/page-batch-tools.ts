import {
  OPERATION_ACCESS,
  PAGE_BATCH_LIMITS,
  PAGE_BATCH_OUTCOMES,
  PAGE_IMPORT_ENDINGS,
  PLATFORM_APP,
  pageRef,
} from "@khizana/shared/host";
import { z } from "zod";
import {
  pageBatchSchema,
  pageFileImportSchema,
} from "../../../pages/application/page-batch-schema";
import type { PageBatchResult } from "../../../pages/application/page-batch-use-cases";
import type { PageFileImport } from "../../../pages/application/page-file-import";
import type { PageUseCases } from "../../../pages/application/page-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { FILE_TOOL_NAMES } from "./file-tools";
import { PAGE_TOOL_NAMES } from "./page-tool-names";

const [, WRITE] = OPERATION_ACCESS;
const [, , , FAILED] = PAGE_BATCH_OUTCOMES;

export interface PageBatchToolDeps {
  readonly pages: Pick<PageUseCases, "createPages">;
  readonly imports: Pick<PageFileImport, "importPageFile">;
}

const batchOutput = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      path: z.string(),
      outcome: z.enum(PAGE_BATCH_OUTCOMES),
      code: z.string().optional(),
    }),
  ),
  created: z.number(),
  updated: z.number(),
  skipped: z.number(),
  failed: z.number(),
  notAttempted: z.array(z.string()),
});

function toReply(result: PageBatchResult) {
  const items = result.items.map(({ id, title, path, outcome, code }) => ({
    id,
    title,
    path,
    outcome,
    code,
  }));
  const saved = items.filter((item) => item.outcome !== FAILED);
  return {
    output: { ...result, items, notAttempted: [...result.notAttempted] },
    refs: saved.map((item) => pageRef(item.id)),
  };
}

function createPages(deps: PageBatchToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.createPages,
      title: "Create pages from files",
      description:
        `Creates up to ${PAGE_BATCH_LIMITS.itemsPerCall} pages in one call from markdown ` +
        "files, the way a GitHub wiki holds them: guides/setup.md becomes a page setup under a " +
        "page guides, made when missing. A file's first # heading is its title, else its file " +
        "name. [[Page Name]] links to a page of the batch or of the workspace with that title; " +
        "with no such page it stays plain text. Safe to repeat: onConflict decides what " +
        "happens to a page already at a path. Everything is checked before the first save; a " +
        "save that still fails stops the call, and the reply names it and the paths not " +
        "attempted. The reply lists ids, titles and paths, never the bodies.",
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: pageBatchSchema,
      output: batchOutput,
    },
    async (ctx, input) => toReply(await deps.pages.createPages(ctx.call, input)),
  );
}

function importPageFiles(deps: PageBatchToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.importPageFiles,
      title: "Import pages from a file",
      description:
        `Imports a file staged with ${FILE_TOOL_NAMES.upload} (app "platform") as pages under ` +
        `a parent page. Takes files ending in ${PAGE_IMPORT_ENDINGS.join(", ")}: one file is one page, titled ` +
        `as in ${PAGE_TOOL_NAMES.createPages}. Use it for a file the user gives you, so its ` +
        "text is sent once, as the upload. The file is removed once its pages are saved. The " +
        "reply lists ids, titles and paths, never the bodies.",
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: pageFileImportSchema,
      output: batchOutput,
    },
    async (ctx, input) => toReply(await deps.imports.importPageFile(ctx.call, input)),
  );
}

export function createPageBatchTools(deps: PageBatchToolDeps): readonly McpTool[] {
  return [createPages(deps), importPageFiles(deps)];
}
