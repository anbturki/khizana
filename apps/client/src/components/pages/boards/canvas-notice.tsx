"use client";

import { cn } from "@anbase/ui";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FLOATING_BAR, ToolButton } from "./tool-button";

/** One line over the top of the stage: what a tool expects next, or why it could not act. */
export function CanvasNotice({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  const t = useTranslations("pages.canvas");
  return (
    <div
      className={cn(
        FLOATING_BAR,
        "top-3 bottom-auto left-1/2 max-w-[calc(100%-1.5rem)] -translate-x-1/2 ps-3 text-sm md:bottom-auto",
        message === null && "hidden",
      )}
      role="status"
    >
      <span className="min-w-0 truncate">{message}</span>
      <ToolButton label={t("dismiss")} onClick={onDismiss}>
        <X aria-hidden />
      </ToolButton>
    </div>
  );
}
