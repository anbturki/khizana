"use client";

import { CANVAS_LIMITS } from "@khizana/shared/host";
import { useReactFlow } from "@xyflow/react";
import { useTranslations } from "next-intl";
import {
  addBoard,
  BOARD_PRESETS,
  type BoardChange,
  type BoardStep,
  changeBoard,
  duplicateBoard,
  moveBoard,
  moveBoardTo,
  removeBoard,
} from "@/features/pages/board-edits";
import type { BoardMessage } from "@/features/pages/canvas-bridge";
import { FIT_PADDING, MAX_ZOOM, MIN_ZOOM, ZOOM_DURATION_MS } from "./canvas-tools";
import type { BoardSelection } from "./use-board-selection";
import type { CanvasDocument } from "./use-canvas-document";

type WheelMessage = Extract<BoardMessage, { type: "wheel" }>;

// Matches d3-zoom's wheel delta so a pinch inside a board zooms like one on the stage.
const WHEEL_ZOOM_RATE = 0.01;

function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export interface CanvasCommands {
  readonly canAdd: boolean;
  readonly add: () => void;
  readonly duplicate: (boardId: string) => void;
  readonly remove: (boardId: string) => void;
  readonly change: (boardId: string, change: BoardChange, typing?: string) => void;
  readonly step: (boardId: string, step: BoardStep) => void;
  readonly canStep: (boardId: string, step: BoardStep) => boolean;
  readonly moveTo: (boardId: string, index: number) => void;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly fit: () => void;
  /** Pans or zooms the stage for a wheel turned inside a board in element mode. */
  readonly wheel: (boardId: string, message: WheelMessage) => void;
}

/** Board edits as undo steps, and the stage's viewport moves. */
export function useCanvasCommands(doc: CanvasDocument, selection: BoardSelection): CanvasCommands {
  const t = useTranslations("pages.canvas");
  const flow = useReactFlow();
  const { content } = doc;
  const canAdd = content.boards.length < CANVAS_LIMITS.boards;

  function selectLast(next: typeof content) {
    doc.commit(next);
    const added = next.boards.at(-1);
    if (added !== undefined) selection.select(added.id);
  }

  function wheel(boardId: string, message: WheelMessage) {
    const board = content.boards.find((each) => each.id === boardId);
    if (board === undefined) return;
    const viewport = flow.getViewport();
    if (!message.ctrl) {
      flow.setViewport({ ...viewport, x: viewport.x - message.dx, y: viewport.y - message.dy });
      return;
    }
    const focusX = board.x + message.cx;
    const focusY = board.y + message.cy;
    const zoom = clampZoom(viewport.zoom * Math.exp(-message.dy * WHEEL_ZOOM_RATE));
    const screenX = focusX * viewport.zoom + viewport.x;
    const screenY = focusY * viewport.zoom + viewport.y;
    flow.setViewport({ x: screenX - focusX * zoom, y: screenY - focusY * zoom, zoom });
  }

  return {
    canAdd,
    add: () => {
      if (!canAdd) return;
      const size = selection.board ?? BOARD_PRESETS.desktop;
      selectLast(
        addBoard(content, size, t("newBoardTitle", { number: content.boards.length + 1 })),
      );
    },
    duplicate: (boardId) => {
      const source = content.boards.find((board) => board.id === boardId);
      if (!canAdd || source === undefined) return;
      selectLast(duplicateBoard(content, boardId, t("copyTitle", { title: source.title })));
    },
    remove: (boardId) => {
      if (content.boards.length <= 1) return;
      selection.clear();
      doc.commit(removeBoard(content, boardId));
    },
    change: (boardId, change, typing) => doc.commit(changeBoard(content, boardId, change), typing),
    step: (boardId, direction) => {
      const next = moveBoard(content, boardId, direction);
      if (next !== null) doc.commit(next);
    },
    canStep: (boardId, direction) => moveBoard(content, boardId, direction) !== null,
    moveTo: (boardId, index) => {
      const next = moveBoardTo(content, boardId, index);
      if (next !== null) doc.commit(next);
    },
    zoomIn: () => void flow.zoomIn({ duration: ZOOM_DURATION_MS }),
    zoomOut: () => void flow.zoomOut({ duration: ZOOM_DURATION_MS }),
    fit: () => void flow.fitView({ padding: FIT_PADDING, duration: ZOOM_DURATION_MS }),
    wheel,
  };
}
