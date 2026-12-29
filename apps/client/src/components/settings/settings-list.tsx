"use client";

import { cn } from "@anbase/ui";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { SettingsSection } from "@/features/settings/sections";
import { SECTION_ICONS } from "./section-icons";
import { SettingsSearch } from "./settings-search";
import { SignOutButton } from "./sign-out-button";
import { useSectionGroups } from "./use-section-groups";

export interface SettingsListProps {
  readonly search: string;
  readonly onSearch: (text: string) => void;
  readonly onSelect: (section: SettingsSection) => void;
  readonly className?: string;
}

/** The phone's first screen: grouped, tone-filled rows that open each section. */
export function SettingsList({ search, onSearch, onSelect, className }: SettingsListProps) {
  const t = useTranslations("settings");
  const { groups, labelOf } = useSectionGroups(search);
  return (
    <nav
      aria-label={t("navLabel")}
      className={cn("flex-col gap-4.5 overflow-y-auto px-5 pt-4 pb-7", className)}
    >
      <SettingsSearch onChange={onSearch} value={search} />
      {groups.map(({ group, sections }) => (
        <div className="flex flex-col gap-2" key={group}>
          <h3 className="px-1 font-semibold text-muted-foreground text-xs">
            {t(`groups.${group}`)}
          </h3>
          <ul className="flex flex-col divide-y divide-divider rounded-[1.125rem] bg-well px-4">
            {sections.map((section) => {
              const Icon = SECTION_ICONS[section];
              return (
                <li key={section}>
                  <button
                    className={cn(
                      "flex w-full items-center gap-3.5 py-2.5 text-start font-medium text-sm",
                      FOCUS_RING,
                    )}
                    onClick={() => onSelect(section)}
                    type="button"
                  >
                    <Icon aria-hidden className="size-[22px] text-muted-foreground" />
                    <span className="flex-1">{labelOf(section)}</span>
                    <ChevronRight
                      aria-hidden
                      className="size-[18px] text-muted-foreground rtl:rotate-180"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <SignOutButton className="px-1 text-sm text-destructive" />
    </nav>
  );
}
