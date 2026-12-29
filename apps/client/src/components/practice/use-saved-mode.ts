"use client";

import { useCallback, useState } from "react";

export const PRACTICE_MODES = ["copy", "recall"] as const;
export type PracticeMode = (typeof PRACTICE_MODES)[number];

const STORAGE_KEY = "client-call-practice-mode";

function read(): PracticeMode {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "recall" ? "recall" : "copy";
  } catch {
    return "copy";
  }
}

/** Copy or Recall, kept in this browser only; a blocked store falls back to Copy. */
export function useSavedMode(): readonly [PracticeMode, (mode: PracticeMode) => void] {
  const [mode, setMode] = useState<PracticeMode>(() =>
    typeof window === "undefined" ? "copy" : read(),
  );
  const choose = useCallback((next: PracticeMode) => {
    setMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The choice still holds for this visit.
    }
  }, []);
  return [mode, choose];
}
