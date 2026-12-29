import type { CanvasContent } from "@khizana/shared/host";

export const CANVAS_HISTORY_STEPS = 50;

/** Earlier and undone contents; unchanged boards are shared between snapshots, not copied. */
export interface CanvasHistory {
  readonly past: readonly CanvasContent[];
  readonly future: readonly CanvasContent[];
}

export const EMPTY_HISTORY: CanvasHistory = { past: [], future: [] };

export function withCheckpoint(history: CanvasHistory, current: CanvasContent): CanvasHistory {
  const past = [...history.past, current].slice(-CANVAS_HISTORY_STEPS);
  return { past, future: [] };
}

export interface HistoryStep {
  readonly history: CanvasHistory;
  readonly content: CanvasContent;
}

export function stepBack(history: CanvasHistory, current: CanvasContent): HistoryStep | null {
  const previous = history.past.at(-1);
  if (previous === undefined) return null;
  return {
    content: previous,
    history: { past: history.past.slice(0, -1), future: [...history.future, current] },
  };
}

export function stepForward(history: CanvasHistory, current: CanvasContent): HistoryStep | null {
  const next = history.future.at(-1);
  if (next === undefined) return null;
  return {
    content: next,
    history: { past: [...history.past, current], future: history.future.slice(0, -1) },
  };
}
