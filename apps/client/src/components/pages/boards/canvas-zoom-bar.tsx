"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { useStore } from "@xyflow/react";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { FLOATING_BAR, keepStageFocus, ToolButton } from "./tool-button";
import type { CanvasCommands } from "./use-canvas-commands";

const PERCENT = 100;

export type CanvasZoomBarProps = Pick<CanvasCommands, "zoomIn" | "zoomOut" | "fit">;

/** Zoom out, the zoom level, zoom in and Fit, at the stage's bottom right. */
export function CanvasZoomBar({ zoomIn, zoomOut, fit }: CanvasZoomBarProps) {
  const t = useTranslations("pages.canvas");
  const zoom = useStore((state) => state.transform[2]);
  return (
    <div
      aria-label={t("zoom")}
      className={cn(FLOATING_BAR, "right-3 hidden @xl:flex")}
      role="toolbar"
      onMouseDown={keepStageFocus}
    >
      <ToolButton label={t("zoomOut")} onClick={zoomOut}>
        <Minus aria-hidden />
      </ToolButton>
      <output aria-live="polite" className="min-w-12 text-center text-sm tabular-nums">
        {t("zoomLevel", { percent: Math.round(zoom * PERCENT) })}
      </output>
      <ToolButton label={t("zoomIn")} onClick={zoomIn}>
        <Plus aria-hidden />
      </ToolButton>
      <span aria-hidden className="mx-1 h-5 w-px bg-divider" />
      <Button
        className="h-8 rounded-lg px-2.5"
        onClick={fit}
        size="sm"
        title={t("fitHint")}
        type="button"
        variant="ghost"
      >
        {t("fit")}
      </Button>
    </div>
  );
}
