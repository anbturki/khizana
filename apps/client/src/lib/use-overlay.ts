"use client";

import { useSearchParams } from "next/navigation";
import { swapParam, type UrlParam, withoutParam, withParam } from "./overlay-url";

// Next.js syncs useSearchParams with native pushState and replaceState and keeps custom history
// state (nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api), so an
// overlay changes the URL without a server round trip. The marker records which overlay this
// tab pushed, so closing it can step back instead of leaving a duplicate entry behind.
const MARKER = "khizanaOverlay";

interface OverlayHistoryState {
  readonly [MARKER]?: UrlParam;
}

function urlWith(query: string): string {
  return `${window.location.pathname}${query}${window.location.hash}`;
}

function pushedHere(param: UrlParam): boolean {
  const state: OverlayHistoryState | null = window.history.state;
  return state?.[MARKER] === param;
}

// Next skips syncing useSearchParams when the state passed to replaceState carries its own __NA
// marker (app-router.js), so only this module's marker may be handed back, never the whole state.
function markerState(): OverlayHistoryState | null {
  const state: OverlayHistoryState | null = window.history.state;
  const marker = state?.[MARKER];
  if (marker === undefined) return null;
  return { [MARKER]: marker };
}

export interface Overlay {
  readonly params: URLSearchParams;
  /** Opens the overlay as a new history entry, so Back closes it. */
  readonly open: (value?: string) => void;
  /** Updates the overlay's value in place, for typing. */
  readonly replace: (value: string) => void;
  /** Closes it, removing only its own parameter. */
  readonly close: () => void;
  /** Closes it and opens another overlay in its place. */
  readonly swapTo: (next: UrlParam, value?: string) => void;
}

export function useOverlay(param: UrlParam): Overlay {
  const params = useSearchParams();

  function open(value = "") {
    const query = withParam(window.location.search, param, value);
    window.history.pushState({ [MARKER]: param }, "", urlWith(query));
  }

  function replace(value: string) {
    const query = withParam(window.location.search, param, value);
    window.history.replaceState(markerState(), "", urlWith(query));
  }

  function close() {
    if (pushedHere(param)) {
      window.history.back();
      return;
    }
    const query = withoutParam(window.location.search, param);
    window.history.replaceState(null, "", urlWith(query));
  }

  function swapTo(next: UrlParam, value = "") {
    const query = swapParam(window.location.search, param, next, value);
    window.history.replaceState({ [MARKER]: next }, "", urlWith(query));
  }

  return { params: new URLSearchParams(params.toString()), open, replace, close, swapTo };
}
