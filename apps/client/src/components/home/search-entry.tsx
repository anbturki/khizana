"use client";

import { cn } from "@anbase/ui";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";

/** Looks like a field and opens the spotlight, where the typing happens. */
export function SearchEntry() {
  const t = useTranslations("home");
  const { workspace } = useWorkspace();
  const spotlight = useOverlay(OVERLAY_PARAMS.search);
  return (
    <button
      aria-haspopup="dialog"
      className={cn(
        "flex cursor-text items-center gap-3 rounded-2xl bg-card px-3 py-2.5 text-start text-muted-foreground text-sm md:px-4 md:py-2.5 md:text-sm",
        FOCUS_RING,
      )}
      onClick={() => spotlight.open()}
      type="button"
    >
      <Search aria-hidden className="size-[18px] shrink-0 md:size-5" />
      <span className="flex-1 truncate">{t("searchIn", { workspace: workspace.name })}</span>
      <kbd
        aria-hidden
        className="hidden rounded-lg bg-background px-2 py-1 font-semibold text-xs md:inline"
      >
        {t("searchShortcut")}
      </kbd>
    </button>
  );
}
