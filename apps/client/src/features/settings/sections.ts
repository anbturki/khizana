import { OVERLAY_PARAMS, withParam } from "@/lib/overlay-url";
import { workspacePath } from "@/lib/routes";

export const SETTINGS_SECTIONS = [
  "general",
  "members",
  "agents",
  "integrations",
  "profile",
  "notifications",
  "appearance",
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const SETTINGS_GROUPS = {
  workspace: ["general", "members", "agents", "integrations"],
  account: ["profile", "notifications", "appearance"],
} as const satisfies Record<string, readonly SettingsSection[]>;
export type SettingsGroup = keyof typeof SETTINGS_GROUPS;

/** Wide screens show this section when the URL names none; phones show the list instead. */
export const DEFAULT_SETTINGS_SECTION: SettingsSection = "general";

/** Views opened from inside a section rather than from the nav, each with the section it sits in. */
export const SETTINGS_SUBVIEWS = { telegram: "integrations" } as const satisfies Record<
  string,
  SettingsSection
>;
export type SettingsSubview = keyof typeof SETTINGS_SUBVIEWS;
export type SettingsView = SettingsSection | SettingsSubview;
export const SETTINGS_VIEW = {
  general: "general",
  members: "members",
  agents: "agents",
  integrations: "integrations",
  telegram: "telegram",
  profile: "profile",
  notifications: "notifications",
  appearance: "appearance",
} as const satisfies { readonly [View in SettingsView]: View };

export function isSettingsSection(value: string): value is SettingsSection {
  return (SETTINGS_SECTIONS as readonly string[]).includes(value);
}

function isSettingsSubview(value: string): value is SettingsSubview {
  return Object.hasOwn(SETTINGS_SUBVIEWS, value);
}

/** The view the URL names, or null when it names none or one that does not exist. */
export function readSettingsView(search: URLSearchParams): SettingsView | null {
  const value = search.get(OVERLAY_PARAMS.settings);
  if (value === null) return null;
  if (isSettingsSection(value) || isSettingsSubview(value)) return value;
  return null;
}

/** The nav section a view belongs to. */
export function sectionOf(view: SettingsView): SettingsSection {
  if (isSettingsSubview(view)) return SETTINGS_SUBVIEWS[view];
  return view;
}

/** Where Back goes from a view: a subview's section, or the section list for a section. */
export function parentOf(view: SettingsView): SettingsSection | null {
  if (isSettingsSubview(view)) return SETTINGS_SUBVIEWS[view];
  return null;
}

/** A link that opens the settings dialog over the workspace home, e.g. for redirects and search. */
export function settingsHref(slug: string, view: SettingsView): string {
  return `${workspacePath(slug)}${withParam("", OVERLAY_PARAMS.settings, view)}`;
}

/** Sections whose label contains `text`, ignoring case, in their group order. */
export function filterSections(
  sections: readonly SettingsSection[],
  labelOf: (section: SettingsSection) => string,
  text: string,
): SettingsSection[] {
  const needle = text.trim().toLocaleLowerCase();
  return sections.filter((section) => labelOf(section).toLocaleLowerCase().includes(needle));
}
