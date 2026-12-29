"use client";

import { useSearchParams } from "next/navigation";
import { type WorkLinkParams, withValues } from "./params";

export interface WorkUrl {
  readonly params: URLSearchParams;
  /** Changes in-place view state (filters, month) without a new history entry. */
  readonly replace: (changes: WorkLinkParams) => void;
  /** Moves to another in-place view (layout, saved view), so Back returns to this one. */
  readonly push: (changes: WorkLinkParams) => void;
}

// Next.js syncs useSearchParams with native pushState and replaceState, so the view changes
// without a server round trip (see use-overlay.ts).
export function useWorkUrl(): WorkUrl {
  const params = new URLSearchParams(useSearchParams().toString());

  function urlWith(changes: WorkLinkParams): string {
    const current = new URLSearchParams(window.location.search);
    return `${window.location.pathname}${withValues(current, changes)}${window.location.hash}`;
  }

  return {
    params,
    replace: (changes) => window.history.replaceState(null, "", urlWith(changes)),
    push: (changes) => window.history.pushState(null, "", urlWith(changes)),
  };
}
