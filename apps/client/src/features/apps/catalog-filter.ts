import { NEEDS_CONSENT } from "@khizana/shared/host";
import type { CatalogEntry, Installation } from "./api";
import { isInstalled } from "./status";

export const CATALOG_STATES = {
  available: "available",
  installed: "installed",
  needsAccess: "needs_access",
} as const;
export type CatalogState = (typeof CATALOG_STATES)[keyof typeof CATALOG_STATES];

export const CATALOG_FILTERS = ["all", ...Object.values(CATALOG_STATES)] as const;
export type CatalogFilter = (typeof CATALOG_FILTERS)[number];
export const ALL_APPS: CatalogFilter = "all";

export interface CatalogItem {
  readonly entry: CatalogEntry;
  readonly installation: Installation | undefined;
  readonly state: CatalogState;
}

export function catalogState(installation: Installation | undefined): CatalogState {
  if (!isInstalled(installation)) return CATALOG_STATES.available;
  if (installation.status === NEEDS_CONSENT) return CATALOG_STATES.needsAccess;
  return CATALOG_STATES.installed;
}

function matchesText(entry: CatalogEntry, text: string): boolean {
  const needle = text.trim().toLocaleLowerCase();
  if (needle === "") return true;
  const haystack = `${entry.name} ${entry.description}`.toLocaleLowerCase();
  return haystack.includes(needle);
}

/** The catalog joined with the workspace's installations, narrowed by a filter chip and text. */
export function catalogItems(
  entries: readonly CatalogEntry[],
  installations: readonly Installation[],
  filter: CatalogFilter,
  text: string,
): CatalogItem[] {
  const byApp = new Map(installations.map((installation) => [installation.app, installation]));
  const items: CatalogItem[] = [];
  for (const entry of entries) {
    const installation = byApp.get(entry.app);
    const state = catalogState(installation);
    const inFilter = filter === ALL_APPS || filter === state;
    if (inFilter && matchesText(entry, text)) items.push({ entry, installation, state });
  }
  return items;
}
