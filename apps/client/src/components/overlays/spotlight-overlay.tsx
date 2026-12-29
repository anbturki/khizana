"use client";

import { useEffect } from "react";
import { SpotlightDialog } from "@/components/spotlight/spotlight-dialog";
import { OVERLAY_PARAMS, readTextParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

const SHORTCUT_KEY = "k";

/** ?search=<text> opens the spotlight over the current page; Cmd/Ctrl+K opens it from anywhere. */
export function SpotlightOverlay() {
  const overlay = useOverlay(OVERLAY_PARAMS.search);
  const text = readTextParam(overlay.params, OVERLAY_PARAMS.search);
  const isOpen = text !== null;
  const { open } = overlay;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const shortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === SHORTCUT_KEY;
      if (!shortcut || isOpen) return;
      event.preventDefault();
      open();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, open]);

  if (text === null) return null;
  return <SpotlightDialog initialText={text} overlay={overlay} />;
}
