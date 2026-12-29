"use client";

import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { SettingsSection } from "@/features/settings/sections";
import { SECTION_ICONS } from "./section-icons";
import { SettingsSearch } from "./settings-search";
import { SignOutButton } from "./sign-out-button";
import { useSectionGroups } from "./use-section-groups";

export interface SettingsNavProps {
  readonly current: SettingsSection;
  readonly search: string;
  readonly onSearch: (text: string) => void;
  readonly onSelect: (section: SettingsSection) => void;
  readonly className?: string;
}

/** The wide-screen section list; the current section is tone-filled, never bolder. */
export function SettingsNav({ current, search, onSearch, onSelect, className }: SettingsNavProps) {
  const t = useTranslations("settings");
  const { groups, labelOf } = useSectionGroups(search);
  return (
    <nav
      aria-label={t("navLabel")}
      className={cn(
        "w-75 shrink-0 flex-col gap-4.5 overflow-y-auto border-divider border-e px-4 py-5",
        className,
      )}
    >
      <SettingsSearch onChange={onSearch} value={search} />
      {groups.map(({ group, sections }, index) => (
        <div
          className={cn("flex flex-col gap-0.5", index > 0 && "border-divider border-t pt-4.5")}
          key={group}
        >
          <h3 className="px-3 py-1.5 font-semibold text-muted-foreground text-xs">
            {t(`groups.${group}`)}
          </h3>
          {sections.map((section) => {
            const Icon = SECTION_ICONS[section];
            const active = section === current;
            return (
              <button
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-start font-medium text-sm transition-colors",
                  FOCUS_RING,
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
                key={section}
                onClick={() => onSelect(section)}
                type="button"
              >
                <Icon aria-hidden className="size-5" />
                {labelOf(section)}
              </button>
            );
          })}
        </div>
      ))}
      <SignOutButton className="mt-auto text-muted-foreground hover:bg-muted/60 hover:text-foreground" />
    </nav>
  );
}
