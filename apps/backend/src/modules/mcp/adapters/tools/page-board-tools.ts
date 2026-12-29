import {
  BLOCK_ID_PATTERN,
  CANVAS_EDIT_LIMITS,
  CANVAS_LIMITS,
  OPERATION_ACCESS,
  PLATFORM_APP,
  pageRef,
  STYLES_TARGET,
} from "@khizana/shared/host";
import { z } from "zod";
import {
  CANVAS_EDIT_KINDS,
  canvasEditsSchema,
} from "../../../pages/application/canvas-edit-schema";
import type { BoardRead, CanvasEdited } from "../../../pages/application/canvas-use-cases";
import type { PageUseCases } from "../../../pages/application/page-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { PAGE_TOOL_NAMES } from "./page-tool-names";
import { outlineItem, sliceFields, uuidParam } from "./page-tool-shapes";

const [READ, WRITE] = OPERATION_ACCESS;
const { readDefaultChars, readMaxChars, opsPerCall } = CANVAS_EDIT_LIMITS;

export interface PageBoardToolDeps {
  readonly pages: Pick<PageUseCases, "readBoard" | "editCanvas" | "describePage">;
}

const boardParam = z
  .string()
  .regex(BLOCK_ID_PATTERN)
  .describe(`A board id from the outline, or "${STYLES_TARGET}" for the shared stylesheet.`);

const readOutput = z.object({
  pageId: z.string(),
  docVersion: z.number(),
  board: z.string(),
  title: z.string().nullable(),
  text: z.string(),
  ...sliceFields,
});

const editResult = z.object({
  kind: z.enum(CANVAS_EDIT_KINDS),
  board: z.string().optional(),
  replaced: z.number().optional(),
});

const editOutput = z.object({
  pageId: z.string(),
  docVersion: z.number(),
  results: z.array(editResult),
  outline: z.array(outlineItem),
  stylesChars: z.number().optional(),
});

function toRead({ page, board, title, slice }: BoardRead) {
  return { pageId: page.id, docVersion: page.docVersion, board, title, ...slice };
}

function toEdited(deps: PageBoardToolDeps, { page, results }: CanvasEdited) {
  const { outline, stylesChars } = deps.pages.describePage(page);
  return {
    pageId: page.id,
    docVersion: page.docVersion,
    results: [...results],
    outline: [...outline],
    stylesChars,
  };
}

function readBoard(deps: PageBoardToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.readBoard,
      title: "Read a board of a canvas",
      description:
        "Reads the HTML of one board of a canvas page, or its shared stylesheet " +
        `with board "${STYLES_TARGET}", ${readDefaultChars} characters by default and at most ` +
        `${readMaxChars} a call. When truncated is true, call again with offset set to ` +
        `nextOffset. Take board ids and sizes from ${PAGE_TOOL_NAMES.getPage}, and read only ` +
        `the part you will change before ${PAGE_TOOL_NAMES.editCanvas}.`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({
          pageId: uuidParam,
          board: boardParam,
          offset: z
            .number()
            .int()
            .min(0)
            .max(CANVAS_LIMITS.contentMaxBytes)
            .optional()
            .describe("Character offset to resume from, as quoted by a truncated reply."),
          limit: z.number().int().min(1).max(readMaxChars).optional(),
        })
        .strict(),
      output: readOutput,
    },
    async (ctx, input) => ({
      output: toRead(await deps.pages.readBoard(ctx.call, input)),
      refs: [pageRef(input.pageId)],
    }),
  );
}

function editCanvas(deps: PageBoardToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PAGE_TOOL_NAMES.editCanvas,
      title: "Edit a canvas",
      description:
        `Changes a canvas page with up to ${opsPerCall} small edits, applied in ` +
        "order and saved as one new version: patch replaces find with replace in one board's " +
        `html, or in the stylesheet with board "${STYLES_TARGET}" (find must match exactly ` +
        "once unless all is true); set_board changes one board's title, html or frame; " +
        "add_board, remove_board (a page keeps one board at least, and its links go with it), " +
        "reorder (every board id once), set_notes (every sticky note: plain text, a colour, " +
        "a place and size off the boards) and set_links (every arrow from one board to " +
        "another, with a label). set_notes and set_links replace the whole list, so send the " +
        `notes and links ${PAGE_TOOL_NAMES.getPage} returned with your change. If any edit ` +
        "cannot apply, nothing is saved. Send the docVersion you read " +
        "to refuse saving over another change. Use this, not a whole new content through " +
        `${PAGE_TOOL_NAMES.updatePage}: the reply is the new docVersion, what each edit did ` +
        "and the board outline, never the markup. The canvas editor cleans a board when a " +
        "person edits it: give ids a prefix (b-hero, not title or forms) and load fonts with " +
        "@import in the stylesheet, since <script>, <link>, <meta> and clobbering ids are dropped.",
      access: WRITE,
      destructive: false,
      idempotent: false,
      input: z
        .object({
          pageId: uuidParam,
          docVersion: z.number().int().min(1).optional(),
          ops: canvasEditsSchema,
        })
        .strict(),
      output: editOutput,
    },
    async (ctx, { pageId, docVersion, ops }) => {
      const edited = await deps.pages.editCanvas(ctx.call, pageId, { docVersion, edits: ops });
      return { output: toEdited(deps, edited), refs: [pageRef(pageId)] };
    },
  );
}

export function createPageBoardTools(deps: PageBoardToolDeps): readonly McpTool[] {
  return [readBoard(deps), editCanvas(deps)];
}
