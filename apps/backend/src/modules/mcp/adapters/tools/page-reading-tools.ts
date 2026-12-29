import {
  formatRef,
  HOST_LIMITS,
  OPERATION_ACCESS,
  PAGE_INCLUDES,
  PAGE_LIMITS,
  PAGE_READ_LIMITS,
  PLATFORM_APP,
  pageRef,
} from "@khizana/shared/host";
import { z } from "zod";
import type { PageRead } from "../../../pages/application/page-reading-use-cases";
import type { PageUseCases } from "../../../pages/application/page-use-cases";
import { cursorParam } from "../../../shared/http/request-input";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { PAGE_TOOL_NAMES } from "./page-tool-names";
import {
  authorshipFields,
  authorshipOf,
  EMBED_SYNTAX,
  kindField,
  outlineOutput,
  sliceFields,
  toOutline,
  uuidParam,
} from "./page-tool-shapes";
import { instant, pageOf } from "./tool-params";

const [READ] = OPERATION_ACCESS;
const { maxChars, previewChars, searchMaxHits, snippetChars } = PAGE_READ_LIMITS;

export interface PageReadingToolDeps {
  readonly pages: Pick<
    PageUseCases,
    "searchPages" | "readPage" | "getPageOutline" | "listPageTree"
  >;
}

const offsetParam = z
  .number()
  .int()
  .min(0)
  .max(PAGE_LIMITS.docMaxBytes)
  .describe("Character offset to resume from, as quoted by a truncated reply's nextOffset.");
const sectionParam = z
  .string()
  .min(1)
  .max(PAGE_READ_LIMITS.sectionRefChars)
  .describe(
    "A sectionId from platform_search_pages or the outline, the heading's text, or its block id.",
  );

const searchHit = z.object({
  pageId: z.string(),
  title: z.string(),
  kind: kindField,
  path: z.string(),
  sectionId: z.string(),
  heading: z.string(),
  snippet: z.string(),
  charCount: z.number(),
  uri: z.string(),
});

const readOutput = z.object({
  pageId: z.string(),
  title: z.string(),
  docVersion: z.number(),
  sectionId: z.string().nullable(),
  heading: z.string().nullable(),
  text: z.string(),
  ...sliceFields,
});

const treeEntry = z.object({
  id: z.string(),
  title: z.string(),
  kind: kindField,
  parentId: z.string().nullable(),
  position: z.number(),
  depth: z.number(),
  hasChildren: z.boolean(),
  ...authorshipFields,
});

function toRead({ page, section, slice }: PageRead) {
  return {
    pageId: page.id,
    title: page.title,
    docVersion: page.docVersion,
    sectionId: section?.sectionId ?? null,
    heading: section?.heading ?? null,
    text: slice.text,
    offset: slice.offset,
    totalChars: slice.totalChars,
    truncated: slice.truncated,
    nextOffset: slice.nextOffset,
  };
}

function searchPages(deps: PageReadingToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.searchPages,
      title: "Search pages",
      description:
        `Searches the workspace's pages and returns at most ${searchMaxHits} matching sections, ` +
        `each with a snippet of about ${snippetChars} characters, its sectionId, its size and ` +
        "where it sits. Start here: it costs a fraction of reading a page, and it points at the " +
        `exact section; read one with ${PAGE_TOOL_NAMES.readPage}. On a canvas ` +
        `page a hit is a board: sectionId is the board id, read with ${PAGE_TOOL_NAMES.readBoard}.`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          query: z.string().min(1).max(HOST_LIMITS.searchQueryChars).describe("Words to look for."),
          spaceId: uuidParam.optional().describe("Only pages of this space."),
          underPageId: uuidParam.optional().describe("Only this page and the pages under it."),
          updatedAfter: instant.optional().describe("Only pages changed after this time."),
          kind: kindField.optional().describe("Only pages of this kind."),
          limit: z.number().int().min(1).max(searchMaxHits).optional(),
        })
        .strict(),
      output: z.object({ hits: z.array(searchHit) }),
    },
    async (ctx, input) => {
      const hits = await deps.pages.searchPages(ctx.call, {
        text: input.query,
        spaceId: input.spaceId,
        underPageId: input.underPageId,
        updatedAfter: input.updatedAfter,
        kind: input.kind,
        limit: input.limit,
      });
      const items = hits.map((hit) => ({ ...hit, uri: formatRef(pageRef(hit.pageId)) }));
      return { output: { hits: items }, refs: hits.map((hit) => pageRef(hit.pageId)) };
    },
  );
}

function readPage(deps: PageReadingToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.readPage,
      title: "Read part of a page",
      description:
        "Reads one section of a page as markdown, by sectionId or heading text, or the whole " +
        `body, at most ${maxChars} characters a call. Long text comes in parts: when truncated ` +
        "is true, call again with offset set to nextOffset. Prefer one section from " +
        `${PAGE_TOOL_NAMES.searchPages} or the outline of ${PAGE_TOOL_NAMES.getPage} over the ` +
        "whole body.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          pageId: uuidParam,
          section: sectionParam.optional(),
          offset: offsetParam.optional(),
        })
        .strict(),
      output: readOutput,
    },
    async (ctx, input) => ({
      output: toRead(await deps.pages.readPage(ctx.call, input)),
      refs: [pageRef(input.pageId)],
    }),
  );
}

function getPage(deps: PageReadingToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.getPage,
      title: "Read a page's outline",
      description:
        "Reads a page's outline: its headings, each with a sectionId and its size in " +
        `characters, and the first ${previewChars} characters of markdown. Read a section with ` +
        `${PAGE_TOOL_NAMES.readPage}. include "blocks" returns the top-level blocks with the ids ` +
        `${PAGE_TOOL_NAMES.updatePage} edits by, and include "full" the markdown, at most ` +
        `${maxChars} characters a call: when truncated is true, call again with offset set to ` +
        "nextOffset. A block with no markdown form has null markdown: leave it alone. A block " +
        `with tooLarge true is over ${maxChars} characters; read it with ` +
        `${PAGE_TOOL_NAMES.readPage} by section. A canvas page has no markdown: its ` +
        "outline lists its boards (id, title, frame, size in characters) and stylesChars the " +
        "shared stylesheet's size, never the markup; notes lists its sticky notes and links " +
        "the labelled arrows between boards that play mode follows. Read a board with " +
        `${PAGE_TOOL_NAMES.readBoard}; change it with ${PAGE_TOOL_NAMES.editCanvas}. An embed ` +
        `reads as one line, ${EMBED_SYNTAX}, never its content; embeds lists each one's title, ` +
        `kind, latestVersion and stale. Read one with ${PAGE_TOOL_NAMES.readBoard} or ` +
        `${PAGE_TOOL_NAMES.readPage} (section = the heading block id).`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          pageId: uuidParam,
          include: z.enum(PAGE_INCLUDES).optional(),
          offset: offsetParam.optional(),
        })
        .strict(),
      output: outlineOutput,
    },
    async (ctx, input) => ({
      output: toOutline(await deps.pages.getPageOutline(ctx.call, input)),
      refs: [pageRef(input.pageId)],
    }),
  );
}

function listPages(deps: PageReadingToolDeps): McpTool {
  const { listDefaultDepth, listMaxDepth, listPageSize } = PAGE_READ_LIMITS;
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.listPages,
      title: "List the pages of a space",
      description:
        "Lists the pages under a parent page, the space's root page by default, down " +
        `depth levels (default ${listDefaultDepth}), ${listPageSize} a call; when hasMore is ` +
        `true, call again with cursor set to nextCursor. Prefer ${PAGE_TOOL_NAMES.searchPages} ` +
        "when you know what you are looking for; this returns the tree.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          spaceId: uuidParam,
          parentId: uuidParam.optional(),
          depth: z.number().int().min(1).max(listMaxDepth).optional(),
          cursor: cursorParam.optional(),
        })
        .strict(),
      output: pageOf(treeEntry),
    },
    async (ctx, input) => {
      const page = await deps.pages.listPageTree(ctx.call, input);
      const items = page.items.map((item) => ({
        id: item.id,
        title: item.title,
        kind: item.kind,
        parentId: item.parentId,
        position: item.position,
        depth: item.depth,
        hasChildren: item.hasChildren,
        ...authorshipOf(item),
      }));
      return { output: { ...page, items }, refs: [] };
    },
  );
}

export function createPageReadingTools(deps: PageReadingToolDeps): readonly McpTool[] {
  return [searchPages(deps), readPage(deps), listPages(deps), getPage(deps)];
}
