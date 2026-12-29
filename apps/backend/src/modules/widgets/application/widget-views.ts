import {
  HOST_CARDS,
  type HostCard,
  MINI_APP_SENSITIVITIES,
  WIDGET_KIND,
  WIDGET_SIZES,
  type WidgetKind,
  type WidgetShape,
  type WidgetSize,
  type WidgetSourceColumns,
} from "@khizana/shared/host";
import type {
  CallerReach,
  DeclaredWidget,
  NamedSource,
  ReachableApp,
  WidgetSources,
} from "./widget-sources";
import type { StoredWidget } from "./widget-store";

const [, HIGH_SENSITIVITY] = MINI_APP_SENSITIVITIES;

export interface WidgetView {
  readonly id: string;
  readonly kind: WidgetKind;
  readonly app: string;
  readonly key: string | null;
  readonly ref: string | null;
  readonly size: WidgetSize;
  readonly position: number;
  /** False when the source is gone or the member can no longer open it. */
  readonly available: boolean;
  readonly sizes: readonly WidgetSize[];
  /** The source's own name: an app widget's title, an app, page or space name; null otherwise. */
  readonly title: string | null;
  readonly shape: WidgetShape | null;
  /** Values stay hidden until the member asks to see them. */
  readonly sensitive: boolean;
}

export interface AppWidgetOption {
  readonly app: string;
  readonly appName: string;
  readonly key: string;
  readonly title: string;
  readonly shape: WidgetShape;
  readonly sizes: readonly WidgetSize[];
}

export interface WidgetGallery {
  readonly hostCards: readonly HostCard[];
  readonly appWidgets: readonly AppWidgetOption[];
  readonly appTiles: readonly NamedSource[];
  readonly spaces: readonly NamedSource[];
}

/** Everything a layout's rows refer to, read once per request. */
export interface ResolvedSources {
  readonly reach: CallerReach;
  readonly pages: ReadonlyMap<string, string>;
  readonly spaces: ReadonlyMap<string, string>;
}

interface Described {
  readonly available: boolean;
  readonly sizes: readonly WidgetSize[];
  readonly title: string | null;
  readonly shape: WidgetShape | null;
  readonly sensitive: boolean;
}

const UNAVAILABLE = { available: false, title: null, shape: null, sensitive: false } as const;

function isHostCard(key: string | null): boolean {
  return HOST_CARDS.some((card) => card === key);
}

export function declaredWidget(
  reach: CallerReach,
  columns: Pick<WidgetSourceColumns, "app" | "widgetKey">,
): { readonly app: ReachableApp; readonly widget: DeclaredWidget } | null {
  const app = reach.apps.get(columns.app);
  const widget = app?.widgets.find((candidate) => candidate.key === columns.widgetKey);
  if (app === undefined || widget === undefined) return null;
  return { app, widget };
}

function named(title: string | undefined): Described {
  if (title === undefined) return { ...UNAVAILABLE, sizes: WIDGET_SIZES };
  return { available: true, sizes: WIDGET_SIZES, title, shape: null, sensitive: false };
}

function describeAppWidget(columns: WidgetSourceColumns, resolved: ResolvedSources): Described {
  const found = declaredWidget(resolved.reach, columns);
  if (found === null) return { ...UNAVAILABLE, sizes: [] };
  const { app, widget } = found;
  return {
    available: true,
    sizes: widget.sizes,
    title: widget.title,
    shape: widget.shape,
    sensitive: app.sensitivity === HIGH_SENSITIVITY,
  };
}

export function describe(columns: WidgetSourceColumns, resolved: ResolvedSources): Described {
  switch (columns.kind) {
    case WIDGET_KIND.hostCard:
      return isHostCard(columns.widgetKey)
        ? { available: true, sizes: WIDGET_SIZES, title: null, shape: null, sensitive: false }
        : { ...UNAVAILABLE, sizes: [] };
    case WIDGET_KIND.appWidget:
      return describeAppWidget(columns, resolved);
    case WIDGET_KIND.page:
      return named(resolved.pages.get(columns.ref ?? ""));
    case WIDGET_KIND.appTile:
      if (columns.ref !== null) return named(resolved.spaces.get(columns.ref));
      return named(resolved.reach.apps.get(columns.app)?.name);
  }
}

export function toWidgetView(widget: StoredWidget, resolved: ResolvedSources): WidgetView {
  const { id, kind, app, widgetKey, ref, size, position } = widget;
  return { id, kind, app, key: widgetKey, ref, size, position, ...describe(widget, resolved) };
}

function referencedPages(rows: readonly WidgetSourceColumns[]): string[] {
  return rows.flatMap((row) =>
    row.kind === WIDGET_KIND.page && row.ref !== null ? [row.ref] : [],
  );
}

function namesOf(sources: readonly NamedSource[]): ReadonlyMap<string, string> {
  return new Map(sources.map((source) => [source.id, source.name]));
}

export async function resolveSources(
  sources: WidgetSources,
  ctx: Parameters<WidgetSources["reach"]>[0],
  rows: readonly WidgetSourceColumns[],
): Promise<ResolvedSources> {
  const pageIds = referencedPages(rows);
  const needsSpaces = rows.some((row) => row.kind === WIDGET_KIND.appTile && row.ref !== null);
  const [reach, pages, spaces] = await Promise.all([
    sources.reach(ctx),
    pageIds.length ? sources.livePages(ctx.workspaceId, pageIds) : [],
    needsSpaces ? sources.liveSpaces(ctx.workspaceId) : [],
  ]);
  return { reach, pages: namesOf(pages), spaces: namesOf(spaces) };
}

export function galleryOf(reach: CallerReach, spaces: readonly NamedSource[]): WidgetGallery {
  const shown = [...reach.apps.values()].filter((app) => app.shown);
  const appWidgets = shown.flatMap((app) =>
    app.widgets.map(({ key, title, shape, sizes }) => ({
      app: app.app,
      appName: app.name,
      key,
      title,
      shape,
      sizes,
    })),
  );
  const appTiles = shown.map((app) => ({ id: app.app, name: app.name }));
  return { hostCards: HOST_CARDS, appWidgets, appTiles, spaces };
}
