import { EMPTY_STORED_DISPLAY, parseStoredDisplay, type StoredDisplay } from "./page-display";
import type { PageDisplayStore } from "./page-display-store";

export const PAGE_DISPLAY_STORAGE_KEY = "khizana.pages.display";

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Settings in this browser's localStorage. Storage can be blocked or full, so the first failure
 * moves the store to memory for the rest of the session instead of losing the change.
 */
export function createDeviceDisplayStore(storage: () => Storage): PageDisplayStore {
  const listeners = new Set<() => void>();
  let inMemory: StoredDisplay | null = null;
  let cachedRaw: string | null = null;
  let cached = EMPTY_STORED_DISPLAY;

  function notify() {
    for (const listener of listeners) listener();
  }

  function read(): StoredDisplay {
    if (inMemory !== null) return inMemory;
    try {
      const raw = storage().getItem(PAGE_DISPLAY_STORAGE_KEY);
      if (raw === cachedRaw) return cached;
      cachedRaw = raw;
      cached = parseStoredDisplay(parseJson(raw));
      return cached;
    } catch {
      inMemory = cached;
      return inMemory;
    }
  }

  function persist(next: StoredDisplay) {
    try {
      storage().setItem(PAGE_DISPLAY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      inMemory = next;
    }
  }

  function write(next: StoredDisplay) {
    if (inMemory === null) persist(next);
    else inMemory = next;
    notify();
  }

  function onStorage(event: StorageEvent) {
    // A null key means another tab cleared all of storage.
    if (event.key === PAGE_DISPLAY_STORAGE_KEY || event.key === null) notify();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  }

  return { read, write, subscribe };
}
