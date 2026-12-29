"use client";

import { useSyncExternalStore } from "react";

const KEY_PREFIX = "khizana.pages.last-space.";

function keyOf(workspaceId: string): string {
  return `${KEY_PREFIX}${workspaceId}`;
}

// Storage throws in a private window or when site data is blocked; the choice is a convenience.
function readLastSpaceId(workspaceId: string): string | null {
  try {
    return window.localStorage.getItem(keyOf(workspaceId));
  } catch {
    return null;
  }
}

/** Remembers, on this device, the space a page was last created in. */
export function rememberLastSpace(workspaceId: string, spaceId: string): void {
  try {
    window.localStorage.setItem(keyOf(workspaceId), spaceId);
  } catch {
    return;
  }
}

function subscribe(): () => void {
  return () => {};
}

function onServer(): null {
  return null;
}

/** The space this device last created a page in; null on the server and before the first one. */
export function useLastSpaceId(workspaceId: string): string | null {
  return useSyncExternalStore(subscribe, () => readLastSpaceId(workspaceId), onServer);
}
