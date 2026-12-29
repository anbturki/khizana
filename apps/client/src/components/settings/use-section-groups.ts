"use client";

import { useTranslations } from "next-intl";
import {
  filterSections,
  SETTINGS_GROUPS,
  type SettingsGroup,
  type SettingsSection,
} from "@/features/settings/sections";

const GROUP_ORDER = ["workspace", "account"] as const satisfies readonly SettingsGroup[];

/** The groups with their sections narrowed by the search text; empty groups drop out. */
export function useSectionGroups(text: string) {
  const t = useTranslations("settings.sections");
  const labelOf = (section: SettingsSection) => t(section);
  const groups = GROUP_ORDER.map((group) => ({
    group,
    sections: filterSections(SETTINGS_GROUPS[group], labelOf, text),
  })).filter(({ sections }) => sections.length);
  return { groups, labelOf };
}
