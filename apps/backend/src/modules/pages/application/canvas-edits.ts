import { type Board, type CanvasContent, STYLES_TARGET } from "@khizana/shared/host";
import {
  type AddBoardEdit,
  CANVAS_EDIT_KINDS,
  type CanvasEdit,
  type CanvasEditKind,
  type PatchEdit,
  type ReorderEdit,
  type SetBoardEdit,
  type SetLinksEdit,
  type SetNotesEdit,
} from "./canvas-edit-schema";
import { findAmbiguous, findNotFound, lastBoard, unknownBoard } from "./canvas-rules";
import { invalid } from "./page-rules";

/** What one edit did; `replaced` counts the matches a patch replaced. */
export interface CanvasEditResult {
  readonly kind: CanvasEditKind;
  /** Absent for a reorder, set_notes and set_links, which name no single board. */
  readonly board?: string;
  readonly replaced?: number;
}

interface Applied {
  readonly content: CanvasContent;
  readonly result: CanvasEditResult;
}

function findBoard(content: CanvasContent, boardId: string, path: string) {
  const index = content.boards.findIndex((board) => board.id === boardId);
  const board = content.boards[index];
  if (board === undefined) throw unknownBoard(path, boardId);
  return { index, board };
}

function withBoard(content: CanvasContent, index: number, board: Board): CanvasContent {
  const boards = content.boards.map((one, at) => (at === index ? board : one));
  return { ...content, boards };
}

// split/join, not String.replace: a replacement holding "$&" or "$1" must land as written.
function patched(source: string, edit: PatchEdit, path: string) {
  const parts = source.split(edit.find);
  const matches = parts.length - 1;
  if (matches === 0) throw findNotFound(`${path}.find`, edit.board);
  if (matches > 1 && edit.all !== true) throw findAmbiguous(`${path}.find`, edit.board, matches);
  return { text: parts.join(edit.replace), matches };
}

function applyPatch(content: CanvasContent, edit: PatchEdit, path: string): Applied {
  if (edit.board === STYLES_TARGET) {
    const styles = patched(content.styles, edit, path);
    const result = { kind: edit.kind, board: edit.board, replaced: styles.matches };
    return { content: { ...content, styles: styles.text }, result };
  }
  const { index, board } = findBoard(content, edit.board, `${path}.board`);
  const html = patched(board.html, edit, path);
  const result = { kind: edit.kind, board: edit.board, replaced: html.matches };
  return { content: withBoard(content, index, { ...board, html: html.text }), result };
}

function applySetBoard(content: CanvasContent, edit: SetBoardEdit, path: string): Applied {
  const { kind, board: boardId, ...fields } = edit;
  const { index, board } = findBoard(content, boardId, `${path}.board`);
  const next: Board = {
    ...board,
    title: fields.title ?? board.title,
    html: fields.html ?? board.html,
    x: fields.x ?? board.x,
    y: fields.y ?? board.y,
    w: fields.w ?? board.w,
    h: fields.h ?? board.h,
  };
  return { content: withBoard(content, index, next), result: { kind, board: boardId } };
}

function applyAddBoard(content: CanvasContent, edit: AddBoardEdit, path: string): Applied {
  const { id } = edit.board;
  if (id === STYLES_TARGET) {
    throw invalid(`${path}.board.id`, `${STYLES_TARGET} names the stylesheet; pick another id.`);
  }
  const at = Math.min(edit.position ?? content.boards.length, content.boards.length);
  const boards = [...content.boards.slice(0, at), edit.board, ...content.boards.slice(at)];
  return { content: { ...content, boards }, result: { kind: edit.kind, board: id } };
}

function applyRemoveBoard(content: CanvasContent, boardId: string, path: string): Applied {
  const { index } = findBoard(content, boardId, `${path}.board`);
  if (content.boards.length === 1) throw lastBoard(`${path}.board`);
  const boards = content.boards.filter((_, at) => at !== index);
  const links = content.links?.filter((link) => link.from !== boardId && link.to !== boardId);
  const result = { kind: CANVAS_EDIT_KINDS.removeBoard, board: boardId };
  return { content: { ...content, boards, links }, result };
}

function applyReorder(content: CanvasContent, edit: ReorderEdit, path: string): Applied {
  const named = new Set(edit.boards);
  const everyBoardOnce = named.size === edit.boards.length && named.size === content.boards.length;
  if (!everyBoardOnce) throw invalid(`${path}.boards`, "Name every board of the page once.");
  const boards = edit.boards.map((boardId) => {
    const board = content.boards.find((one) => one.id === boardId);
    if (board === undefined) throw unknownBoard(`${path}.boards`, boardId);
    return board;
  });
  return { content: { ...content, boards }, result: { kind: edit.kind } };
}

function applySetNotes(content: CanvasContent, edit: SetNotesEdit): Applied {
  return { content: { ...content, notes: edit.notes }, result: { kind: edit.kind } };
}

function applySetLinks(content: CanvasContent, edit: SetLinksEdit): Applied {
  return { content: { ...content, links: edit.links }, result: { kind: edit.kind } };
}

function applyEdit(content: CanvasContent, edit: CanvasEdit, path: string): Applied {
  switch (edit.kind) {
    case CANVAS_EDIT_KINDS.patch:
      return applyPatch(content, edit, path);
    case CANVAS_EDIT_KINDS.setBoard:
      return applySetBoard(content, edit, path);
    case CANVAS_EDIT_KINDS.addBoard:
      return applyAddBoard(content, edit, path);
    case CANVAS_EDIT_KINDS.removeBoard:
      return applyRemoveBoard(content, edit.board, path);
    case CANVAS_EDIT_KINDS.reorder:
      return applyReorder(content, edit, path);
    case CANVAS_EDIT_KINDS.setNotes:
      return applySetNotes(content, edit);
    case CANVAS_EDIT_KINDS.setLinks:
      return applySetLinks(content, edit);
  }
}

/** Every edit in order over one content; the first that cannot apply refuses them all. */
export function applyCanvasEdits(content: CanvasContent, edits: readonly CanvasEdit[]) {
  let current = content;
  const results: CanvasEditResult[] = [];
  edits.forEach((edit, index) => {
    const applied = applyEdit(current, edit, `ops.${index}`);
    current = applied.content;
    results.push(applied.result);
  });
  return { content: current, results };
}
