"use client";

import { useTranslations } from "next-intl";
import { ALL_APPS, catalogItems } from "@/features/apps/catalog-filter";
import { useCatalog, useInstallations } from "@/features/apps/hooks";
import { useSearch } from "@/features/search/hooks";
import type { SpotlightDestination, SpotlightSources } from "@/features/search/spotlight";
import { type SettingsSection, settingsHref } from "@/features/settings/sections";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { type WorkspaceSection, workspacePath } from "@/lib/routes";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const SEARCH_DEBOUNCE_MS = 200;
const PAGE_DESTINATIONS = [
  "home",
  "activity",
  "notifications",
  "apps",
] as const satisfies readonly WorkspaceSection[];
const SETTINGS_DESTINATIONS = ["members", "agents"] as const satisfies readonly SettingsSection[];
export const DESTINATIONS = [...PAGE_DESTINATIONS, ...SETTINGS_DESTINATIONS] as const;

export function useSpotlightSources(text: string, recent: readonly string[]) {
  const t = useTranslations("spotlight.goto");
  const { workspace } = useWorkspace();
  const catalog = useCatalog();
  const installations = useInstallations(workspace.id);
  const settled = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const search = useSearch(workspace.id, settled);
  const pages = PAGE_DESTINATIONS.map((section) => ({
    id: section,
    label: t(section),
    href: workspacePath(workspace.slug, section),
  }));
  const settings = SETTINGS_DESTINATIONS.map((section) => ({
    id: section,
    label: t(section),
    href: settingsHref(workspace.slug, section),
  }));
  const destinations: SpotlightDestination[] = [...pages, ...settings];
  const hits = (search.data?.data ?? []).map((hit) => ({
    uri: hit.uri,
    app: hit.ref.app,
    title: hit.card.title,
  }));
  const sources: SpotlightSources = {
    text,
    recent,
    apps: catalog.data?.data ?? [],
    hits,
    destinations,
  };
  const searching = settled !== "" && search.isFetching;
  const items = catalogItems(
    catalog.data?.data ?? [],
    installations.data?.data ?? [],
    ALL_APPS,
    "",
  );
  return { sources, items, searching };
}
