"use client";

import type { Board } from "@khizana/shared/host";
import { useState } from "react";
import { changeBoard } from "@/features/pages/board-edits";
import {
  BOARD_MESSAGE,
  type BoardMessage,
  HOST_MESSAGE,
  type SelectedElement,
} from "@/features/pages/canvas-bridge";
import {
  cleanBoardHtml,
  ELEMENT_WRITE,
  type ElementPatch,
  type ElementWrite,
  patchElement,
  removeElement,
} from "@/features/pages/canvas-element-edits";
import { type InsertSpec, insertElement } from "@/features/pages/canvas-insert";
import type { BoardFrames } from "./board-frames";
import type { CanvasDocument } from "./use-canvas-document";

export interface ElementEditing {
  /** The board in element mode, if any. */
  readonly boardId: string | null;
  readonly element: SelectedElement | null;
  /** The last write would have made the board longer than a board may be. */
  readonly tooLong: boolean;
  readonly enter: (boardId: string) => void;
  readonly exit: () => void;
  readonly receive: (boardId: string, message: BoardMessage) => void;
  readonly selectPath: (path: string | null) => void;
  readonly patch: (patch: ElementPatch) => void;
  readonly remove: () => void;
  /** Adds an element to a board, enters element mode there and selects it once the board loads. */
  readonly insert: (boardId: string, spec: InsertSpec) => void;
}

/**
 * Element mode on one board: the bridge reports what is clicked, and every change is written to
 * the board's markup here, cleaned, and stored as one undo step.
 */
export function useElementEditing(doc: CanvasDocument, frames: BoardFrames): ElementEditing {
  const [boardId, setBoardId] = useState<string | null>(null);
  const [element, setElement] = useState<SelectedElement | null>(null);
  const [tooLong, setTooLong] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const board: Board | undefined = doc.content.boards.find((each) => each.id === boardId);

  function write(id: string, written: ElementWrite) {
    setTooLong(written.result === ELEMENT_WRITE.tooLong);
    if (written.result !== ELEMENT_WRITE.written) return;
    doc.commit(changeBoard(doc.content, id, { html: written.html }));
  }

  function selectPath(path: string | null) {
    if (boardId !== null) frames.post(boardId, { type: HOST_MESSAGE.select, path });
  }

  function receive(sender: string, message: BoardMessage) {
    if (sender !== boardId) return;
    switch (message.type) {
      case BOARD_MESSAGE.ready:
        frames.post(sender, { type: HOST_MESSAGE.mode, editing: true });
        if (pendingPath !== null) {
          selectPath(pendingPath);
          setPendingPath(null);
        } else if (element !== null) selectPath(element.path);
        return;
      case BOARD_MESSAGE.select:
        setElement(message.element);
        return;
      case BOARD_MESSAGE.clear:
        setElement(null);
        return;
      case BOARD_MESSAGE.html:
        write(sender, cleanBoardHtml(message.html));
        return;
      default:
        return;
    }
  }

  function exit() {
    if (boardId !== null) frames.post(boardId, { type: HOST_MESSAGE.mode, editing: false });
    setBoardId(null);
    setElement(null);
    setTooLong(false);
  }

  return {
    boardId: board === undefined ? null : boardId,
    element: board === undefined ? null : element,
    tooLong,
    enter: (id) => {
      setBoardId(id);
      setElement(null);
      setTooLong(false);
    },
    exit,
    receive,
    selectPath,
    patch: (change) => {
      if (board !== undefined && element !== null) {
        write(board.id, patchElement(board.html, element.path, change));
      }
    },
    remove: () => {
      if (board === undefined || element === null) return;
      write(board.id, removeElement(board.html, element.path));
      setElement(null);
    },
    insert: (id, spec) => {
      const target = doc.content.boards.find((each) => each.id === id);
      if (target === undefined) return;
      const written = insertElement(target.html, spec);
      setTooLong(written.result === ELEMENT_WRITE.tooLong);
      if (written.result !== ELEMENT_WRITE.written) return;
      doc.commit(changeBoard(doc.content, id, { html: written.html }));
      setBoardId(id);
      setElement(null);
      setPendingPath(written.path);
    },
  };
}
