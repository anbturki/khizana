"use client";

import { BLOCK_ID_PATTERN, type Board, type CanvasContent } from "@khizana/shared/host";
import { OVERLAY_PARAMS, readPatternParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

export interface BoardSelection {
  /** The board the URL names, when the page has it; nothing selected otherwise. */
  readonly board: Board | undefined;
  readonly select: (boardId: string) => void;
  readonly clear: () => void;
}

/**
 * The selected board lives in `?board=<id>`, so a link opens on it. Switching replaces the
 * entry, so Back leaves the page rather than stepping through boards.
 */
export function useBoardSelection(content: CanvasContent): BoardSelection {
  const overlay = useOverlay(OVERLAY_PARAMS.board);
  const boardId = readPatternParam(overlay.params, OVERLAY_PARAMS.board, BLOCK_ID_PATTERN);
  return {
    board: content.boards.find((board) => board.id === boardId),
    select: (id) => {
      if (id !== boardId) overlay.replace(id);
    },
    clear: () => {
      if (boardId !== null) overlay.close();
    },
  };
}
