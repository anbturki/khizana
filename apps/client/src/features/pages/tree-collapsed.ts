"use client";

import { useSyncExternalStore } from "react";

const KEY = "khizana.pages.tree-collapsed";
const CHANGE_EVENT = "khizana:tree-collapsed";
const COLLAPSED = "1";

// Storage throws in a private window or when site data is blocked; the tree then stays open.
function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === COLLAPSED;
  } catch {
    return false;
  }
}

function write(collapsed: boolean): void {
  try {
    if (collapsed) window.localStorage.setItem(KEY, COLLAPSED);
    else window.localStorage.removeItem(KEY);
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

const OPEN_ON_SERVER = () => false;

/** Whether the wide-screen page tree is folded away; remembered on this device. */
export function useTreeCollapsed() {
  const collapsed = useSyncExternalStore(subscribe, read, OPEN_ON_SERVER);
  return { collapsed, toggle: () => write(!collapsed) };
}
