import {
  Activity,
  Bell,
  FileText,
  House,
  LayoutGrid,
  type LucideIcon,
  Search,
  Settings2,
} from "lucide-react";
import type { WorkspaceSection } from "@/lib/routes";

export const NAV_SECTIONS = [
  "home",
  "pages",
  "activity",
  "notifications",
  "apps",
] as const satisfies readonly WorkspaceSection[];
export type NavSection = (typeof NAV_SECTIONS)[number];

/** Search and settings are not pages: their entries open a dialog over the current one. */
export const SEARCH_ENTRY = "search";
export const SETTINGS_ENTRY = "settings";
export type NavEntry = NavSection | typeof SEARCH_ENTRY | typeof SETTINGS_ENTRY;

export const NAV_ICONS = {
  home: House,
  search: Search,
  pages: FileText,
  activity: Activity,
  notifications: Bell,
  apps: LayoutGrid,
  settings: Settings2,
} as const satisfies Record<NavEntry, LucideIcon>;

export const TOP_BAR_SECTIONS = [
  "home",
  "pages",
  "activity",
  "notifications",
] as const satisfies readonly NavSection[];

export const BOTTOM_BAR_ENTRIES = [
  "home",
  "pages",
  SEARCH_ENTRY,
  "apps",
] as const satisfies readonly NavEntry[];
