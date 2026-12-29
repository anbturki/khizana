"use client";

import { useSyncExternalStore } from "react";
import { RECENT_SEARCHES_KEY, readRecentSearches, rememberSearch } from "./recent-searches";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const browserSnapshot = () => window.localStorage.getItem(RECENT_SEARCHES_KEY);
const serverSnapshot = () => null;

/** Recent searches kept in this browser only; empty during the server render. */
export function useRecentSearches() {
  const raw = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  const recent = raw === null ? [] : readRecentSearches({ getItem: () => raw, setItem: () => {} });

  function remember(text: string) {
    rememberSearch(window.localStorage, text);
    for (const listener of listeners) listener();
  }

  return { recent, remember };
}
