"use client";

import { AddAppsDialog } from "@/components/add-apps/add-apps-dialog";
import { isOverlayOpen, OVERLAY_PARAMS, readAppParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

const BROWSE = "";

/** ?add-apps browses the catalog; ?add-apps=<app> opens that app's detail pane. */
export function AddAppsOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.addApps);
  if (!isOverlayOpen(overlay.params, OVERLAY_PARAMS.addApps)) return null;
  // Picking an app swaps the pane in place, so Back closes the whole dialog in one step.
  return (
    <AddAppsDialog
      onClose={overlay.close}
      onSelect={(app) => overlay.replace(app ?? BROWSE)}
      selected={readAppParam(overlay.params, OVERLAY_PARAMS.addApps)}
    />
  );
}
