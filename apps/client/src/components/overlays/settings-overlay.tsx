"use client";

import { SettingsDialog } from "@/components/settings/settings-dialog";
import { readSettingsView } from "@/features/settings/sections";
import { isOverlayOpen, OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

const NO_SECTION = "";

/** ?settings=<view>; switching views replaces the entry, so Back closes the dialog. */
export function SettingsOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.settings);
  if (!isOverlayOpen(overlay.params, OVERLAY_PARAMS.settings)) return null;
  return (
    <SettingsDialog
      onClose={overlay.close}
      onSelect={(view) => overlay.replace(view ?? NO_SECTION)}
      view={readSettingsView(overlay.params)}
    />
  );
}
