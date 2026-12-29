"use client";

import { BOARD_MESSAGE, type BoardMessage } from "@/features/pages/canvas-bridge";
import type { BoardFrames } from "./board-frames";
import { runShortcut } from "./canvas-shortcuts";
import { useBoardBridge } from "./use-board-bridge";
import type { CanvasCommands } from "./use-canvas-commands";
import type { CanvasDocument } from "./use-canvas-document";
import { type KeyPress, useCanvasKeys } from "./use-canvas-keys";
import type { ElementEditing } from "./use-element-editing";
import type { ItemCommands } from "./use-item-commands";
import type { StageSelection } from "./use-stage-selection";
import type { StageTools } from "./use-stage-tools";

export interface CanvasInputDeps {
  readonly doc: CanvasDocument;
  readonly editable: boolean;
  readonly frames: BoardFrames;
  readonly tools: StageTools;
  readonly elements: ElementEditing;
  readonly commands: CanvasCommands;
  readonly items: ItemCommands;
  readonly stage: StageSelection;
  readonly editingId: string | null;
  readonly onPlay: (boardId: string) => void;
  readonly enterElements: (boardId: string) => void;
  readonly exitElements: () => void;
}

/** The canvas shortcuts, typed on the page or inside a board, and the messages board frames send. */
export function useCanvasInput(deps: CanvasInputDeps): void {
  const { doc, editable, frames, tools, elements, commands, items, stage, editingId } = deps;

  function removeSelected(): boolean {
    if (stage.link !== undefined) items.removeItems([stage.link.id]);
    else if (stage.group.length > 0) items.removeItems(stage.group);
    else if (stage.note !== undefined) items.removeItems([stage.note.id]);
    else return false;
    stage.clear();
    return true;
  }

  function onKey(press: KeyPress) {
    return runShortcut(press, {
      editable,
      board: stage.board,
      tool: tools.tool,
      inElements: editingId !== null,
      hasElement: elements.element !== null,
      doc,
      commands,
      setTool: tools.choose,
      play: deps.onPlay,
      enterElements: deps.enterElements,
      exitElements: deps.exitElements,
      removeElement: elements.remove,
      clearSelection: stage.clear,
      removeSelected,
    });
  }

  function onMessage(boardId: string, message: BoardMessage) {
    if (message.type === BOARD_MESSAGE.wheel) commands.wheel(boardId, message);
    else if (message.type === BOARD_MESSAGE.key) onKey(message);
    else elements.receive(boardId, message);
  }

  useBoardBridge(frames, onMessage);
  useCanvasKeys(onKey);
}
