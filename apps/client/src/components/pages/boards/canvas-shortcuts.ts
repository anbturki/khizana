import type { Board } from "@khizana/shared/host";
import { CANVAS_TOOL, type CanvasTool, isEditTool, toolForKey } from "./canvas-tools";
import type { CanvasCommands } from "./use-canvas-commands";
import type { CanvasDocument } from "./use-canvas-document";
import type { KeyPress } from "./use-canvas-keys";

export interface ShortcutTarget {
  readonly editable: boolean;
  /** The one board selected, if exactly one is. */
  readonly board: Board | undefined;
  readonly tool: CanvasTool;
  /** Element mode is on for the selected board. */
  readonly inElements: boolean;
  readonly hasElement: boolean;
  readonly doc: CanvasDocument;
  readonly commands: CanvasCommands;
  readonly setTool: (tool: CanvasTool) => void;
  readonly play: (boardId: string) => void;
  readonly enterElements: (boardId: string) => void;
  readonly exitElements: () => void;
  readonly removeElement: () => void;
  readonly clearSelection: () => void;
  /** Removes the selected notes, link or several boards; false when none of those is selected. */
  readonly removeSelected: () => boolean;
}

const UNDO_KEYS = new Set(["z", "Z"]);
const REDO_KEY = "y";
const DUPLICATE_KEY = "d";
const DELETE_KEYS = new Set(["Delete", "Backspace"]);
const ZOOM_IN_KEYS = new Set(["+", "="]);
const ZOOM_OUT_KEY = "-";
const FIT_KEY = "0";

function historyKey(press: KeyPress, target: ShortcutTarget): boolean {
  if (!target.editable) return false;
  if (UNDO_KEYS.has(press.key)) {
    if (press.shift) target.doc.redo();
    else target.doc.undo();
    return true;
  }
  if (press.key === REDO_KEY) {
    target.doc.redo();
    return true;
  }
  if (press.key === DUPLICATE_KEY && target.board !== undefined && !target.inElements) {
    target.commands.duplicate(target.board.id);
    return true;
  }
  return false;
}

function leave(target: ShortcutTarget): boolean {
  if (target.tool !== CANVAS_TOOL.select) target.setTool(CANVAS_TOOL.select);
  else if (target.inElements) target.exitElements();
  else target.clearSelection();
  return true;
}

function remove(target: ShortcutTarget): boolean {
  if (!target.editable) return false;
  if (target.inElements) {
    if (target.hasElement) target.removeElement();
    return true;
  }
  if (target.removeSelected()) return true;
  if (target.board === undefined) return false;
  target.commands.remove(target.board.id);
  return true;
}

function open(target: ShortcutTarget): boolean {
  const { board } = target;
  if (board === undefined || target.inElements) return false;
  if (target.editable) target.enterElements(board.id);
  else target.play(board.id);
  return true;
}

function viewKey(key: string, target: ShortcutTarget): boolean {
  const tool = toolForKey(key);
  if (tool !== undefined && (target.editable || !isEditTool(tool))) target.setTool(tool);
  else if (ZOOM_IN_KEYS.has(key)) target.commands.zoomIn();
  else if (key === ZOOM_OUT_KEY) target.commands.zoomOut();
  else if (key === FIT_KEY) target.commands.fit();
  else return false;
  return true;
}

/** Runs the canvas shortcut `press` names; false when it names none, so the browser keeps it. */
export function runShortcut(press: KeyPress, target: ShortcutTarget): boolean {
  if (press.meta) return historyKey(press, target);
  if (press.key === "Escape") return leave(target);
  if (DELETE_KEYS.has(press.key)) return remove(target);
  if (press.key === "Enter") return open(target);
  return viewKey(press.key, target);
}
