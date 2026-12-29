"use client";

import type { CanvasContent } from "@khizana/shared/host";
import { useEffect, useRef, useState } from "react";
import { spreadStacked } from "@/features/pages/board-edits";
import { isSavableContent } from "@/features/pages/canvas-content";
import {
  type CanvasHistory,
  EMPTY_HISTORY,
  type HistoryStep,
  stepBack,
  stepForward,
  withCheckpoint,
} from "@/features/pages/canvas-history";
import type { Autosave } from "@/features/pages/use-autosave";

export interface CanvasDocument {
  readonly content: CanvasContent;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /**
   * Applies `next` as one undo step. Changes that share a `coalesce` key in a row (typing in one
   * field) fold into the first one's step.
   */
  readonly commit: (next: CanvasContent, coalesce?: string) => void;
  /** Records the current content as an undo step before a gesture's live changes. */
  readonly checkpoint: () => void;
  /** Updates the content without a new undo step: the moves inside a drag or resize. */
  readonly apply: (update: (current: CanvasContent) => CanvasContent) => void;
  readonly undo: () => void;
  readonly redo: () => void;
}

interface DocumentState {
  readonly content: CanvasContent;
  readonly history: CanvasHistory;
}

/** The canvas as edited here, with undo and redo; every savable change is queued for autosave. */
export function useCanvasDocument(initial: CanvasContent, autosave: Autosave): CanvasDocument {
  const [state, setState] = useState<DocumentState>(() => ({
    content: spreadStacked(initial),
    history: EMPTY_HISTORY,
  }));
  const queued = useRef(state.content);
  const coalesced = useRef<string | null>(null);

  useEffect(() => {
    if (state.content === queued.current) return;
    queued.current = state.content;
    if (isSavableContent(state.content)) autosave.schedule(state.content);
  }, [state.content, autosave]);

  function checkpoint() {
    coalesced.current = null;
    setState((current) => ({
      ...current,
      history: withCheckpoint(current.history, current.content),
    }));
  }

  function commit(next: CanvasContent, coalesce?: string) {
    const fold = coalesce !== undefined && coalesce === coalesced.current;
    coalesced.current = coalesce ?? null;
    setState((current) => ({
      content: next,
      history: fold ? current.history : withCheckpoint(current.history, current.content),
    }));
  }

  function apply(update: (current: CanvasContent) => CanvasContent) {
    setState((current) => ({ ...current, content: update(current.content) }));
  }

  function travel(step: (history: CanvasHistory, content: CanvasContent) => HistoryStep | null) {
    coalesced.current = null;
    setState((current) => step(current.history, current.content) ?? current);
  }

  return {
    content: state.content,
    canUndo: state.history.past.length > 0,
    canRedo: state.history.future.length > 0,
    commit,
    checkpoint,
    apply,
    undo: () => travel(stepBack),
    redo: () => travel(stepForward),
  };
}
