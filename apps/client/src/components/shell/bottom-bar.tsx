"use client";

import { cn } from "@anbase/ui";
import { User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { isSectionActive, workspacePath } from "@/lib/routes";
import { useOverlay } from "@/lib/use-overlay";
import { BOTTOM_BAR_ENTRIES, NAV_ICONS, SEARCH_ENTRY } from "./nav-sections";

const ITEM_CLASS =
  "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl font-semibold text-[11px] transition-colors";
const IDLE_CLASS = "text-muted-foreground hover:text-foreground";
const ACTIVE_CLASS = "bg-accent text-accent-foreground";
const ICON_CLASS = "size-5";

/** The phone's main navigation: four entries and You, which opens settings; each a 44px-plus target. */
export function BottomBar({ className }: { className?: string }) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const { workspace } = useWorkspace();
  const spotlight = useOverlay(OVERLAY_PARAMS.search);
  const settings = useOverlay(OVERLAY_PARAMS.settings);

  return (
    <nav
      aria-label={t("mainNav")}
      className={cn(
        "grid grid-cols-5 gap-1 bg-card px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]",
        className,
      )}
    >
      {BOTTOM_BAR_ENTRIES.map((entry) => {
        const Icon = NAV_ICONS[entry];
        if (entry === SEARCH_ENTRY) {
          return (
            <button
              className={cn(ITEM_CLASS, FOCUS_RING, IDLE_CLASS)}
              key={entry}
              onClick={() => spotlight.open()}
              type="button"
            >
              <Icon aria-hidden className={ICON_CLASS} />
              {t(entry)}
            </button>
          );
        }
        const active = isSectionActive(pathname, workspace.slug, entry);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(ITEM_CLASS, FOCUS_RING, active ? ACTIVE_CLASS : IDLE_CLASS)}
            href={workspacePath(workspace.slug, entry)}
            key={entry}
          >
            <Icon aria-hidden className={ICON_CLASS} />
            {t(entry)}
          </Link>
        );
      })}
      <button
        aria-haspopup="dialog"
        className={cn(ITEM_CLASS, FOCUS_RING, IDLE_CLASS)}
        onClick={() => settings.open()}
        type="button"
      >
        <User aria-hidden className={ICON_CLASS} />
        {t("you")}
      </button>
    </nav>
  );
}
