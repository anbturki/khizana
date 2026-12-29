import {
  CANVAS_CONTENT_VERSION,
  DEFAULT_PAGE_KIND,
  OPERATION_ACCESS,
  PAGE_INCLUDES,
  PAGE_KINDS,
  PAGE_LIMITS,
  PAGE_READ_LIMITS,
  type PageInclude,
  PLATFORM_APP,
  pageRef,
} from "@khizana/shared/host";
import { z } from "zod";
import type { PageView } from "../../../pages/application/page-deps";
import { pageEditsSchema } from "../../../pages/application/page-edit-schema";
import type { VersionInfo } from "../../../pages/application/page-store";
import type { PageUseCases } from "../../../pages/application/page-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { createPageBatchTools, type PageBatchToolDeps } from "./page-batch-tools";
import { createPageBoardTools, type PageBoardToolDeps } from "./page-board-tools";
import { createPageReadingTools, type PageReadingToolDeps } from "./page-reading-tools";
import { createPageSpaceTools, type PageSpaceToolDeps } from "./page-space-tools";
import { PAGE_TOOL_NAMES } from "./page-tool-names";
import {
  agentItem,
  compactAgent,
  contentField,
  EMBED_SYNTAX,
  kindField,
  outlineOutput,
  toOutline,
  uuidParam,
} from "./page-tool-shapes";
import { confirmParam, isoOrNull } from "./tool-params";

export { PAGE_TOOL_NAMES } from "./page-tool-names";

const [READ, WRITE] = OPERATION_ACCESS;

export interface PageToolDeps {
  readonly pages: PageReadingToolDeps["pages"] &
    PageBoardToolDeps["pages"] &
    Pick<
      PageUseCases,
      | "createPageFromMarkdown"
      | "editPage"
      | "replaceContent"
      | "describePage"
      | "createPages"
      | "movePage"
      | "archivePage"
      | "restorePage"
      | "restoreVersion"
      | "listVersions"
    >;
  readonly spaces: PageSpaceToolDeps["spaces"];
  readonly imports: PageBatchToolDeps["imports"];
}

const markdown = z.string().max(PAGE_LIMITS.markdownChars);
const writeInclude = z
  .enum(PAGE_INCLUDES)
  .describe(
    "Absent: the reply is the page and its outline only. outline adds the first " +
      `${PAGE_READ_LIMITS.previewChars} characters of markdown, full the markdown and blocks ` +
      `the blocks with their ids, at most ${PAGE_READ_LIMITS.maxChars} characters; read the ` +
      `rest with ${PAGE_TOOL_NAMES.getPage}.`,
  );

const pageSummary = z.object({
  id: z.string(),
  title: z.string(),
  kind: kindField,
  docVersion: z.number(),
  archivedAt: z.string().nullable(),
});

const versionItem = z.object({
  version: z.number(),
  actorId: z.string(),
  agent: agentItem.optional(),
  savedAt: z.string(),
});

function toSummary(page: PageView) {
  const { id: pageId, title, kind, docVersion } = page;
  return { id: pageId, title, kind, docVersion, archivedAt: isoOrNull(page.archivedAt) };
}

function toWritten(deps: PageToolDeps, saved: PageView, include?: PageInclude) {
  return toOutline(deps.pages.describePage(saved, include));
}

function toVersion(version: VersionInfo) {
  return {
    version: version.version,
    actorId: version.actorId,
    agent: compactAgent(version.agent),
    savedAt: version.createdAt.toISOString(),
  };
}

function createPage(deps: PageToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.createPage,
      title: "Create a page",
      description:
        "Creates a page under a parent page (a space's root page for a top-level page), with " +
        "an optional title and a markdown body. Mention another page with a markdown link to " +
        "its khizana: reference. Embed a board of a canvas or a doc section as its own " +
        `paragraph: ${EMBED_SYNTAX}; without ?version= it always shows the latest. ` +
        "The reply is the page and its outline, not the body. For " +
        `several pages or a folder of files, use ${PAGE_TOOL_NAMES.createPages}. A page's ` +
        `kind (${PAGE_KINDS.join(", ")}; default ${DEFAULT_PAGE_KIND}) is set here and never ` +
        "changes. A doc takes markdown; a canvas takes content instead: " +
        `{ v: ${CANVAS_CONTENT_VERSION}, styles: CSS shared by every board, boards: [{ id, title, ` +
        `x, y, w, h, html }] }. Board html is shown in a sandbox. ` +
        `Change a canvas afterwards with ${PAGE_TOOL_NAMES.editCanvas}.`,
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: z
        .object({
          parentId: uuidParam,
          title: z.string().max(PAGE_LIMITS.titleChars).optional(),
          kind: kindField.optional(),
          markdown: markdown.optional(),
          content: contentField.optional(),
          include: writeInclude.optional(),
        })
        .strict(),
      output: outlineOutput,
    },
    async (ctx, { include, ...input }) => {
      const page = await deps.pages.createPageFromMarkdown(ctx.call, input);
      return { output: toWritten(deps, page, include), refs: [pageRef(page.id)] };
    },
  );
}

function updatePage(deps: PageToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.updatePage,
      title: "Change a page",
      description:
        "Applies edits in order and saves once: append markdown, insert_after a block id, " +
        "replace_block by id, replace_section by sectionId or heading text (the heading and " +
        "everything under it, up to the next heading of the same or a higher level; send the " +
        "heading again to keep it), rename the page, or replace_all the body. replace_section " +
        "and replace_all are refused while what they replace holds a block markdown cannot " +
        "carry; edit by block id then. A canvas page takes content instead of " +
        "edits: the whole new content, saved over docVersion when sent; that resends every " +
        `board, so prefer ${PAGE_TOOL_NAMES.editCanvas}, which sends only what changes. The ` +
        "reply is the page and its outline, not the body.",
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: z
        .object({
          pageId: uuidParam,
          edits: pageEditsSchema.optional(),
          content: contentField.optional(),
          docVersion: z.number().int().min(1).optional(),
          include: writeInclude.optional(),
        })
        .strict()
        .refine((input) => (input.edits === undefined) !== (input.content === undefined), {
          message: "Send edits or content, not both.",
          path: ["edits"],
        }),
      output: outlineOutput,
    },
    async (ctx, { pageId, edits, content, docVersion, include }) => {
      const saved =
        edits === undefined
          ? await deps.pages.replaceContent(ctx.call, pageId, { content, docVersion })
          : (await deps.pages.editPage(ctx.call, pageId, edits)).page;
      return { output: toWritten(deps, saved, include), refs: [pageRef(pageId)] };
    },
  );
}

function movePage(deps: PageToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.movePage,
      title: "Move a page",
      description:
        "Moves a page, with everything under it, under another parent page of the workspace, " +
        "at an optional position among that parent's pages. Use it to reorder or reorganise.",
      access: WRITE,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          pageId: uuidParam,
          parentId: uuidParam,
          position: z.number().int().min(0).max(PAGE_LIMITS.pagesPerWorkspace).optional(),
        })
        .strict(),
      output: pageSummary,
    },
    async (ctx, { pageId, ...move }) => ({
      output: toSummary(await deps.pages.movePage(ctx.call, pageId, move)),
      refs: [pageRef(pageId)],
    }),
  );
}

function deletePage(deps: PageToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.deletePage,
      title: "Move a page to the trash",
      description:
        "Moves a page and every page under it to the trash. Ask the user first. Nothing is " +
        "erased: platform_restore_page brings the same pages back.",
      access: WRITE,
      destructive: true,
      idempotent: true,
      input: z.object({ pageId: uuidParam, confirm: confirmParam }).strict(),
      output: pageSummary,
    },
    async (ctx, { pageId }) => ({
      output: toSummary(await deps.pages.archivePage(ctx.call, pageId)),
      refs: [pageRef(pageId)],
    }),
  );
}

function restorePage(deps: PageToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.restorePage,
      title: "Restore a page",
      description:
        "Without a version, brings a page back from the trash with the pages that went with " +
        "it. With a version from platform_list_page_versions, puts that earlier body back as a " +
        "new save, which can itself be undone.",
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: z.object({ pageId: uuidParam, version: z.number().int().min(1).optional() }).strict(),
      output: pageSummary,
    },
    async (ctx, { pageId, version }) => {
      const page =
        version === undefined
          ? await deps.pages.restorePage(ctx.call, pageId)
          : await deps.pages.restoreVersion(ctx.call, pageId, version);
      return { output: toSummary(page), refs: [pageRef(pageId)] };
    },
  );
}

function listVersions(deps: PageToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.listVersions,
      title: "List a page's versions",
      description:
        "Lists the saved versions of a page, newest first, with who saved each and when. Use " +
        "it when the user wants to undo changes; restore one with platform_restore_page.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({ pageId: uuidParam }).strict(),
      output: z.object({ items: z.array(versionItem) }),
    },
    async (ctx, { pageId }) => ({
      output: { items: (await deps.pages.listVersions(ctx.call, pageId)).map(toVersion) },
      refs: [pageRef(pageId)],
    }),
  );
}

export function createPageTools(deps: PageToolDeps): readonly McpTool[] {
  return [
    ...createPageSpaceTools(deps),
    ...createPageReadingTools(deps),
    createPage(deps),
    updatePage(deps),
    ...createPageBoardTools(deps),
    ...createPageBatchTools(deps),
    movePage(deps),
    deletePage(deps),
    restorePage(deps),
    listVersions(deps),
  ];
}
