"use client";

import { useSyncExternalStore } from "react";
import { createDeviceDisplayStore } from "./device-display-store";
import {
  DEFAULT_PAGE_DISPLAY,
  DISPLAY_SCOPE,
  type DisplayScope,
  EMPTY_STORED_DISPLAY,
  hasPageOverride,
  type PageDisplay,
  resolvePageDisplay,
  type StoredDisplay,
} from "./page-display";
import type { PageDisplayStore } from "./page-display-store";

const pageDisplayStore: PageDisplayStore = createDeviceDisplayStore(() => window.localStorage);

const serverSnapshot = () => EMPTY_STORED_DISPLAY;

function withoutPage(stored: StoredDisplay, pageId: string): StoredDisplay {
  const { [pageId]: _removed, ...pages } = stored.pages;
  return { ...stored, pages };
}

export interface PageDisplayControl {
  /** What this page shows with now. */
  readonly display: PageDisplay;
  readonly hasOverride: boolean;
  /** The values one scope holds, to show in the settings. */
  readonly settingsFor: (scope: DisplayScope) => PageDisplay;
  readonly update: <Key extends keyof PageDisplay>(
    scope: DisplayScope,
    key: Key,
    value: PageDisplay[Key],
  ) => void;
  /** Drops this page's override, or puts all pages back to the defaults. */
  readonly reset: (scope: DisplayScope) => void;
}

/** A page's display settings, kept on this device: its own override, else the one for all pages. */
export function usePageDisplay(pageId: string): PageDisplayControl {
  const stored = useSyncExternalStore(
    pageDisplayStore.subscribe,
    pageDisplayStore.read,
    serverSnapshot,
  );
  const display = resolvePageDisplay(stored, pageId);

  function settingsFor(scope: DisplayScope): PageDisplay {
    return scope === DISPLAY_SCOPE.page ? display : stored.all;
  }

  function update<Key extends keyof PageDisplay>(
    scope: DisplayScope,
    key: Key,
    value: PageDisplay[Key],
  ) {
    const current = pageDisplayStore.read();
    if (scope === DISPLAY_SCOPE.all) {
      pageDisplayStore.write({ ...current, all: { ...current.all, [key]: value } });
      return;
    }
    const base = resolvePageDisplay(current, pageId);
    const pages = { ...current.pages, [pageId]: { ...base, [key]: value } };
    pageDisplayStore.write({ ...current, pages });
  }

  function reset(scope: DisplayScope) {
    const current = pageDisplayStore.read();
    const next =
      scope === DISPLAY_SCOPE.all
        ? { ...current, all: DEFAULT_PAGE_DISPLAY }
        : withoutPage(current, pageId);
    pageDisplayStore.write(next);
  }

  return { display, hasOverride: hasPageOverride(stored, pageId), settingsFor, update, reset };
}
