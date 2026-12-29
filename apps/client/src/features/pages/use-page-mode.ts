"use client";

import { isOverlayOpen, NEW_PAGE_EDIT, OVERLAY_PARAMS, type UrlParam } from "@/lib/overlay-url";
import { type Overlay, useOverlay } from "@/lib/use-overlay";

export const PAGE_MODES = ["read", "edit"] as const;
export type PageMode = (typeof PAGE_MODES)[number];
export const PAGE_MODE = { read: "read", edit: "edit" } as const satisfies Record<
  PageMode,
  PageMode
>;

const MODE_PARAMS = {
  read: OVERLAY_PARAMS.readPage,
  edit: OVERLAY_PARAMS.editPage,
} as const satisfies Record<PageMode, UrlParam>;

export interface PageModeControl {
  readonly mode: PageMode;
  readonly setMode: (next: PageMode) => void;
}

function modeInUrl(params: URLSearchParams): PageMode | null {
  if (isOverlayOpen(params, MODE_PARAMS.edit)) return PAGE_MODE.edit;
  if (isOverlayOpen(params, MODE_PARAMS.read)) return PAGE_MODE.read;
  return null;
}

/**
 * `?edit` or `?read` in the URL wins, so Back and refresh keep the mode; without one the page
 * opens in `openIn`. Only a member who may edit ever edits.
 */
export function usePageMode(mayEdit: boolean, openIn: PageMode): PageModeControl {
  const overlays: Record<PageMode, Overlay> = {
    read: useOverlay(MODE_PARAMS.read),
    edit: useOverlay(MODE_PARAMS.edit),
  };
  const explicit = modeInUrl(overlays.edit.params);
  const wanted = explicit ?? openIn;
  const mode = mayEdit ? wanted : PAGE_MODE.read;

  function setMode(next: PageMode) {
    if (next === mode) return;
    if (explicit === null) {
      overlays[next].open();
      return;
    }
    if (next === openIn) overlays[explicit].close();
    else overlays[explicit].swapTo(MODE_PARAMS[next]);
  }

  return { mode, setMode };
}

/** Whether the page opened straight after it was created (`?edit=new`). */
export function useJustCreated(): boolean {
  const { params } = useOverlay(MODE_PARAMS.edit);
  return params.get(MODE_PARAMS.edit) === NEW_PAGE_EDIT;
}
