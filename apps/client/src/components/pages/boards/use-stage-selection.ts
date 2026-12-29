"use client";

import type { Board, CanvasContent, CanvasLink, CanvasNote } from "@khizana/shared/host";
import { useState } from "react";
import { linksOf, notesOf } from "@/features/pages/canvas-items";
import type { BoardSelection } from "./use-board-selection";

export interface StageSelection {
  /** Every selected board and note. */
  readonly ids: ReadonlySet<string>;
  /** The one board selected, when exactly one item is and it is a board. */
  readonly board: Board | undefined;
  /** The one note selected, when exactly one item is and it is a note. */
  readonly note: CanvasNote | undefined;
  readonly link: CanvasLink | undefined;
  /** The selected boards and notes, when more than one is. */
  readonly group: readonly string[];
  readonly pick: (ids: readonly string[]) => void;
  readonly pickLink: (linkId: string) => void;
  readonly clear: () => void;
}

/**
 * One board selected lives in the URL (see `useBoardSelection`); several items, a note or a link
 * are picked here only, since a link to them would open on nothing a reader can act on.
 */
export function useStageSelection(content: CanvasContent, boards: BoardSelection): StageSelection {
  const [picked, setPicked] = useState<readonly string[] | null>(null);
  const [linkId, setLinkId] = useState<string | null>(null);
  const known = new Set([...content.boards, ...notesOf(content)].map((item) => item.id));
  const urlBoard = boards.board === undefined ? [] : [boards.board.id];
  const ids = (picked ?? urlBoard).filter((id) => known.has(id));
  const only = ids.length === 1 ? ids[0] : undefined;

  function pick(next: readonly string[]) {
    setLinkId(null);
    const first = next[0];
    if (next.length === 1 && first !== undefined && content.boards.some((b) => b.id === first)) {
      setPicked(null);
      boards.select(first);
      return;
    }
    setPicked(next);
    boards.clear();
  }

  return {
    ids: new Set(ids),
    board: content.boards.find((board) => board.id === only),
    note: notesOf(content).find((note) => note.id === only),
    link: linksOf(content).find((link) => link.id === linkId),
    group: ids.length > 1 ? ids : [],
    pick,
    pickLink: (id) => {
      setPicked([]);
      boards.clear();
      setLinkId(id);
    },
    clear: () => {
      setPicked(null);
      setLinkId(null);
      boards.clear();
    },
  };
}
