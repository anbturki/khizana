import {
  BLOCK_ID_PATTERN,
  CANVAS_EDIT_LIMITS,
  CANVAS_LIMITS,
  canvasLinkSchema,
  canvasNoteSchema,
} from "@khizana/shared/host";
import { z } from "zod";

export const CANVAS_EDIT_KINDS = {
  patch: "patch",
  setBoard: "set_board",
  addBoard: "add_board",
  removeBoard: "remove_board",
  reorder: "reorder",
  setNotes: "set_notes",
  setLinks: "set_links",
} as const;
export type CanvasEditKind = (typeof CANVAS_EDIT_KINDS)[keyof typeof CANVAS_EDIT_KINDS];

const boardId = z.string().regex(BLOCK_ID_PATTERN);
const html = z.string().max(CANVAS_LIMITS.boardHtmlChars);
const title = z.string().max(CANVAS_LIMITS.boardTitleChars);
const place = z.number();

const patchEdit = z
  .object({
    kind: z.literal(CANVAS_EDIT_KINDS.patch),
    board: boardId.describe('A board id, or "styles" for the stylesheet every board shares.'),
    find: z.string().min(1).max(CANVAS_LIMITS.boardHtmlChars),
    replace: z.string().max(CANVAS_LIMITS.boardHtmlChars),
    all: z.boolean().optional().describe("Replace every match; without it find must match once."),
  })
  .strict();

const setBoardEdit = z
  .object({
    kind: z.literal(CANVAS_EDIT_KINDS.setBoard),
    board: boardId,
    title: title.optional(),
    html: html.optional(),
    x: place.optional(),
    y: place.optional(),
    w: place.optional(),
    h: place.optional(),
  })
  .strict();

const addBoardEdit = z
  .object({
    kind: z.literal(CANVAS_EDIT_KINDS.addBoard),
    board: z.object({ id: boardId, title, x: place, y: place, w: place, h: place, html }).strict(),
    position: z.number().int().min(0).max(CANVAS_LIMITS.boards).optional(),
  })
  .strict();

const removeBoardEdit = z
  .object({ kind: z.literal(CANVAS_EDIT_KINDS.removeBoard), board: boardId })
  .strict();

const reorderEdit = z
  .object({
    kind: z.literal(CANVAS_EDIT_KINDS.reorder),
    boards: z.array(boardId).min(1).max(CANVAS_LIMITS.boards),
  })
  .strict();

const setNotesEdit = z
  .object({
    kind: z.literal(CANVAS_EDIT_KINDS.setNotes),
    notes: z.array(canvasNoteSchema).max(CANVAS_LIMITS.notes),
  })
  .strict();

const setLinksEdit = z
  .object({
    kind: z.literal(CANVAS_EDIT_KINDS.setLinks),
    links: z.array(canvasLinkSchema).max(CANVAS_LIMITS.links),
  })
  .strict();

/** One change to a canvas's boards, notes, links or stylesheet; the same shape over HTTP and MCP. */
export const canvasEditSchema = z.discriminatedUnion("kind", [
  patchEdit,
  setBoardEdit,
  addBoardEdit,
  removeBoardEdit,
  reorderEdit,
  setNotesEdit,
  setLinksEdit,
]);
export type CanvasEdit = z.infer<typeof canvasEditSchema>;
export type PatchEdit = z.infer<typeof patchEdit>;
export type SetBoardEdit = z.infer<typeof setBoardEdit>;
export type AddBoardEdit = z.infer<typeof addBoardEdit>;
export type ReorderEdit = z.infer<typeof reorderEdit>;
export type SetNotesEdit = z.infer<typeof setNotesEdit>;
export type SetLinksEdit = z.infer<typeof setLinksEdit>;

function sentChars(edit: CanvasEdit): number {
  switch (edit.kind) {
    case CANVAS_EDIT_KINDS.patch:
      return edit.find.length + edit.replace.length;
    case CANVAS_EDIT_KINDS.setBoard:
      return edit.html?.length ?? 0;
    case CANVAS_EDIT_KINDS.addBoard:
      return edit.board.html.length;
    case CANVAS_EDIT_KINDS.setNotes:
      return edit.notes.reduce((total, note) => total + note.text.length, 0);
    case CANVAS_EDIT_KINDS.removeBoard:
    case CANVAS_EDIT_KINDS.reorder:
    case CANVAS_EDIT_KINDS.setLinks:
      return 0;
  }
}

export const canvasEditsSchema = z
  .array(canvasEditSchema)
  .min(1)
  .max(CANVAS_EDIT_LIMITS.opsPerCall)
  .refine(
    (edits) =>
      edits.reduce((total, edit) => total + sentChars(edit), 0) <= CANVAS_LIMITS.contentMaxBytes,
    { message: `One call sends at most ${CANVAS_LIMITS.contentMaxBytes} characters of markup.` },
  );
