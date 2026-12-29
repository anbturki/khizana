import { CANVAS_EDIT_LIMITS, STYLES_TARGET } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import type { CanvasEdit } from "./canvas-edit-schema";
import { applyCanvasEdits, type CanvasEditResult } from "./canvas-edits";
import { unknownBoard } from "./canvas-rules";
import { type PageUseCaseDeps, type PageView, writeAccess } from "./page-deps";
import { requireBoards } from "./page-kinds/resolve-kind";
import type { UpdatePageInput } from "./page-use-cases";
import { sliceText, type TextSlice } from "./text-slice";

export interface ReadBoardInput {
  readonly pageId: string;
  /** A board id, or the stylesheet. */
  readonly board: string;
  readonly offset?: number;
  readonly limit?: number;
}

export interface BoardRead {
  readonly page: PageView;
  readonly board: string;
  /** Null for the stylesheet. */
  readonly title: string | null;
  readonly slice: TextSlice;
}

export interface EditCanvasInput {
  /** The `docVersion` the edits were written against; absent, the version read now. */
  readonly docVersion?: number;
  readonly edits: readonly CanvasEdit[];
}

export interface CanvasEdited {
  readonly page: PageView;
  readonly results: readonly CanvasEditResult[];
}

interface CanvasWrites {
  readonly getPage: (ctx: CallContext, id: string) => Promise<PageView>;
  readonly updatePage: (ctx: CallContext, id: string, input: UpdatePageInput) => Promise<PageView>;
}

/** Bounded reads of one board's markup, and batched edits saved as one new version. */
export function createCanvasUseCases(deps: PageUseCaseDeps, writes: CanvasWrites) {
  async function readBoard(ctx: CallContext, input: ReadBoardInput): Promise<BoardRead> {
    const page = await writes.getPage(ctx, input.pageId);
    const content = requireBoards(page);
    const offset = input.offset ?? 0;
    const limit = Math.min(
      input.limit ?? CANVAS_EDIT_LIMITS.readDefaultChars,
      CANVAS_EDIT_LIMITS.readMaxChars,
    );
    if (input.board === STYLES_TARGET) {
      const slice = sliceText(content.styles, offset, limit);
      return { page, board: STYLES_TARGET, title: null, slice };
    }
    const board = content.boards.find((one) => one.id === input.board);
    if (board === undefined) throw unknownBoard("board", input.board);
    return {
      page,
      board: board.id,
      title: board.title,
      slice: sliceText(board.html, offset, limit),
    };
  }

  /** The update use case saves the result, so the version, audit row and search follow as usual. */
  async function editCanvas(
    ctx: CallContext,
    pageId: string,
    input: EditCanvasInput,
  ): Promise<CanvasEdited> {
    await writeAccess(deps, ctx);
    const page = await writes.getPage(ctx, pageId);
    const { content, results } = applyCanvasEdits(requireBoards(page), input.edits);
    const docVersion = input.docVersion ?? page.docVersion;
    const saved = await writes.updatePage(ctx, page.id, { content, docVersion });
    return { page: saved, results };
  }

  return { readBoard, editCanvas };
}
