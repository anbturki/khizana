"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";

const KEY_PREFIX = "khizana.pages.expanded-spaces.";
const CHANGE_EVENT = "khizana:expanded-spaces";
const NONE = "[]";
const storedIds = z.array(z.string());

function keyOf(workspaceId: string): string {
  return `${KEY_PREFIX}${workspaceId}`;
}

// Storage throws in a private window or when site data is blocked; every space then stays collapsed.
function readRaw(workspaceId: string): string {
  try {
    return window.localStorage.getItem(keyOf(workspaceId)) ?? NONE;
  } catch {
    return NONE;
  }
}

function parseIds(raw: string): ReadonlySet<string> {
  try {
    const parsed = storedIds.safeParse(JSON.parse(raw));
    return new Set(parsed.success ? parsed.data : []);
  } catch {
    return new Set();
  }
}

function write(workspaceId: string, ids: ReadonlySet<string>): void {
  try {
    window.localStorage.setItem(keyOf(workspaceId), JSON.stringify([...ids]));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function onServer(): string {
  return NONE;
}

export interface ExpandedSpaces {
  readonly isExpanded: (spaceId: string) => boolean;
  readonly toggle: (spaceId: string) => void;
}

/** Which spaces show their pages; collapsed by default, remembered on this device only. */
export function useExpandedSpaces(workspaceId: string): ExpandedSpaces {
  const raw = useSyncExternalStore(subscribe, () => readRaw(workspaceId), onServer);
  const ids = parseIds(raw);

  function toggle(spaceId: string) {
    const next = new Set(ids);
    if (!next.delete(spaceId)) next.add(spaceId);
    write(workspaceId, next);
  }

  return { isExpanded: (spaceId) => ids.has(spaceId), toggle };
}
