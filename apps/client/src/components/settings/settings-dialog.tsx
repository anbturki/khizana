"use client";

import { DialogClose, DialogContent, DialogRoot, DialogTitle } from "@anbase/components";
import { cn } from "@anbase/ui";
import { ChevronLeft, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import {
  DEFAULT_SETTINGS_SECTION,
  parentOf,
  type SettingsView,
  sectionOf,
} from "@/features/settings/sections";
import { SettingsList } from "./settings-list";
import { SettingsNav } from "./settings-nav";
import { SettingsPane } from "./settings-pane";

// A full-height sheet from the bottom on a phone; a large dialog inside a 3rem margin on wider
// screens. The vendored content keeps its border; the shadow is the floating-layer token.
const CONTENT_CLASS =
  "inset-x-0 w-auto top-8 bottom-0 flex max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none rounded-t-[1.75rem] border-b-0 bg-card p-0 shadow-(--shadow-float) outline-none md:inset-12 md:mx-auto md:max-w-[72.5rem] md:rounded-[1.75rem] md:border-b";
const ICON_BUTTON = "flex rounded-lg bg-background p-2";

export interface SettingsDialogProps {
  /** The view the URL names; null shows the list on a phone and General on wider screens. */
  readonly view: SettingsView | null;
  readonly onSelect: (view: SettingsView | null) => void;
  readonly onClose: () => void;
}

export function SettingsDialog({ view, onSelect, onClose }: SettingsDialogProps) {
  const t = useTranslations("settings");
  const [search, setSearch] = useState("");
  const shown = view ?? DEFAULT_SETTINGS_SECTION;
  const inSection = view !== null;
  const parent = parentOf(shown);
  const backLabel = parent === null ? t("back") : t("backTo", { section: t(`sections.${parent}`) });

  return (
    <DialogRoot onOpenChange={(open) => open || onClose()} open>
      <DialogContent aria-describedby={undefined} className={CONTENT_CLASS} showCloseButton={false}>
        <div className="flex items-center gap-3 border-divider border-b px-4 py-2.5 md:px-5 md:py-3">
          {inSection ? (
            <button
              aria-label={backLabel}
              className={cn(ICON_BUTTON, FOCUS_RING, "md:hidden")}
              onClick={() => onSelect(parent)}
              type="button"
            >
              <ChevronLeft aria-hidden className="size-4 rtl:rotate-180" />
            </button>
          ) : null}
          <DialogTitle className="min-w-0 flex-1 truncate font-semibold text-base">
            <span className={inSection ? "md:hidden" : "hidden"}>{t(`sections.${shown}`)}</span>
            <span className={inSection ? "hidden md:inline" : ""}>{t("title")}</span>
          </DialogTitle>
          <DialogClose aria-label={t("close")} className={cn(ICON_BUTTON, FOCUS_RING)}>
            <X aria-hidden className="size-4" />
          </DialogClose>
        </div>
        <div className="flex min-h-0 flex-1">
          <SettingsNav
            className="hidden md:flex"
            current={sectionOf(shown)}
            onSearch={setSearch}
            onSelect={onSelect}
            search={search}
          />
          <SettingsList
            className={inSection ? "hidden" : "flex min-w-0 flex-1 md:hidden"}
            onSearch={setSearch}
            onSelect={onSelect}
            search={search}
          />
          <div
            className={cn(
              "min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-4 md:flex md:px-6 md:py-5",
              inSection ? "flex" : "hidden",
            )}
          >
            <SettingsPane onSelect={onSelect} view={shown} />
          </div>
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
