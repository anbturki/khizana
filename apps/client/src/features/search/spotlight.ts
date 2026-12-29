import type { MiniAppAccent } from "@khizana/shared/host";

export const SPOTLIGHT_GROUPS = ["recent", "apps", "items", "goto"] as const;
export type SpotlightGroup = (typeof SPOTLIGHT_GROUPS)[number];

export interface SpotlightApp {
  readonly app: string;
  readonly name: string;
  readonly description: string;
  readonly icon: string;
  readonly accent: MiniAppAccent;
}

export interface SpotlightHit {
  readonly uri: string;
  readonly app: string;
  readonly title: string;
}

export interface SpotlightDestination {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

export type SpotlightOption =
  | { readonly group: "recent"; readonly id: string; readonly text: string }
  | { readonly group: "apps"; readonly id: string; readonly app: SpotlightApp }
  | { readonly group: "items"; readonly id: string; readonly hit: SpotlightHit }
  | { readonly group: "goto"; readonly id: string; readonly destination: SpotlightDestination };

export const SPOTLIGHT_APP_LIMIT = 5;

export interface SpotlightSources {
  readonly text: string;
  readonly recent: readonly string[];
  readonly apps: readonly SpotlightApp[];
  readonly hits: readonly SpotlightHit[];
  readonly destinations: readonly SpotlightDestination[];
}

function includesText(value: string, needle: string): boolean {
  return value.toLocaleLowerCase().includes(needle);
}

/** Every option in display order, grouped; an empty query lists recent searches only. */
export function spotlightOptions(sources: SpotlightSources): SpotlightOption[] {
  const needle = sources.text.trim().toLocaleLowerCase();
  if (needle === "") {
    return sources.recent.map((text) => ({ group: "recent", id: `recent:${text}`, text }));
  }
  const apps = sources.apps
    .filter((app) => includesText(`${app.name} ${app.description}`, needle))
    .slice(0, SPOTLIGHT_APP_LIMIT)
    .map((app): SpotlightOption => ({ group: "apps", id: `app:${app.app}`, app }));
  const items = sources.hits.map(
    (hit): SpotlightOption => ({ group: "items", id: `item:${hit.uri}`, hit }),
  );
  const destinations = sources.destinations
    .filter((destination) => includesText(destination.label, needle))
    .map(
      (destination): SpotlightOption => ({
        group: "goto",
        id: `goto:${destination.id}`,
        destination,
      }),
    );
  return [...apps, ...items, ...destinations];
}

/** The option after moving `step` from `index`, wrapping at both ends; 0 for an empty list. */
export function movedIndex(index: number, step: number, count: number): number {
  if (!count) return 0;
  return (index + step + count) % count;
}
