import { z } from "zod";
import { PLATFORM_APP } from "./constants";

export const WIDGET_KINDS = ["host_card", "app_widget", "app_tile", "page"] as const;
export type WidgetKind = (typeof WIDGET_KINDS)[number];
export const WIDGET_KIND = {
  hostCard: "host_card",
  appWidget: "app_widget",
  appTile: "app_tile",
  page: "page",
} as const satisfies Record<string, WidgetKind>;

export const WIDGET_SIZES = ["s", "m", "l"] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];
export const WIDGET_SIZE = {
  small: "s",
  medium: "m",
  large: "l",
} as const satisfies Record<string, WidgetSize>;
export const DEFAULT_WIDGET_SIZE: WidgetSize = WIDGET_SIZE.medium;

export const WIDGET_SHAPES = ["stat", "list", "checklist", "action"] as const;
export type WidgetShape = (typeof WIDGET_SHAPES)[number];
export const WIDGET_SHAPE = {
  stat: "stat",
  list: "list",
  checklist: "checklist",
  action: "action",
} as const satisfies Record<WidgetShape, WidgetShape>;

export const HOST_CARDS = [
  "greeting",
  "search",
  "recent_activity",
  "connected_agents",
  "notifications",
  "reminders_due",
  "app_launcher",
  "spaces",
] as const;
export type HostCard = (typeof HOST_CARDS)[number];
export const HOST_CARD = {
  greeting: "greeting",
  search: "search",
  recentActivity: "recent_activity",
  connectedAgents: "connected_agents",
  notifications: "notifications",
  remindersDue: "reminders_due",
  appLauncher: "app_launcher",
  spaces: "spaces",
} as const satisfies Record<string, HostCard>;

const PER_BATCH = HOST_CARDS.length;
// The largest valid widget in an add body is under 200 bytes; the envelope is the rest.
const ITEM_BYTES = 256;
const ENVELOPE_BYTES = 1_024;

export const WIDGET_LIMITS = {
  perMember: 40,
  perApp: 8,
  perBatch: PER_BATCH,
  titleChars: 60,
  keyChars: 64,
  textChars: 120,
  listItems: 8,
  excerptChars: 600,
  /** App operations one read of a home's content runs at once. */
  dataConcurrency: 4,
  requestBytes: PER_BATCH * ITEM_BYTES + ENVELOPE_BYTES,
} as const;

export const WIDGET_ERROR_CODES = {
  limitReached: "widgets.limit_reached",
  duplicate: "widgets.duplicate",
  sizeNotAllowed: "widgets.size_not_allowed",
  tooLarge: "widgets.too_large",
} as const;

/** A declared widget's key: lowercase words joined by underscores; never renamed once published. */
export const WIDGET_KEY_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
/** The top-level property of an operation's output that holds a widget's data. */
export const WIDGET_FIELD_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const APP_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const appId = z.string().regex(APP_ID_PATTERN);
const widgetKey = z.string().regex(WIDGET_KEY_PATTERN);

const hostCardSourceSchema = z
  .object({ kind: z.literal(WIDGET_KIND.hostCard), card: z.enum(HOST_CARDS) })
  .strict();
const appWidgetSourceSchema = z
  .object({ kind: z.literal(WIDGET_KIND.appWidget), app: appId, key: widgetKey })
  .strict();
const appTileSourceSchema = z.object({ kind: z.literal(WIDGET_KIND.appTile), app: appId }).strict();
const spaceTileSourceSchema = z
  .object({ kind: z.literal(WIDGET_KIND.appTile), spaceId: z.uuid() })
  .strict();
const pageSourceSchema = z.object({ kind: z.literal(WIDGET_KIND.page), pageId: z.uuid() }).strict();

/** What a widget shows: one of the four sources, named by id, never by URL. */
export const widgetSourceSchema = z.union([
  hostCardSourceSchema,
  appWidgetSourceSchema,
  appTileSourceSchema,
  spaceTileSourceSchema,
  pageSourceSchema,
]);
export type WidgetSource = z.infer<typeof widgetSourceSchema>;

export interface DefaultHomeWidget {
  readonly source: WidgetSource;
  readonly size: WidgetSize;
}

/** What a member's home holds the first time they open it, and again after a reset. */
export const DEFAULT_HOME: readonly DefaultHomeWidget[] = [
  {
    source: { kind: WIDGET_KIND.hostCard, card: HOST_CARD.appLauncher },
    size: WIDGET_SIZE.large,
  },
];

/** How a widget names its source: `app` is the platform for host cards, pages and spaces. */
export interface WidgetSourceColumns {
  readonly kind: WidgetKind;
  readonly app: string;
  readonly widgetKey: string | null;
  readonly ref: string | null;
}

export function widgetSourceColumns(source: WidgetSource): WidgetSourceColumns {
  switch (source.kind) {
    case WIDGET_KIND.hostCard:
      return { kind: source.kind, app: PLATFORM_APP, widgetKey: source.card, ref: null };
    case WIDGET_KIND.appWidget:
      return { kind: source.kind, app: source.app, widgetKey: source.key, ref: null };
    case WIDGET_KIND.page:
      return { kind: source.kind, app: PLATFORM_APP, widgetKey: null, ref: source.pageId };
    case WIDGET_KIND.appTile:
      if ("spaceId" in source) {
        return { kind: source.kind, app: PLATFORM_APP, widgetKey: null, ref: source.spaceId };
      }
      return { kind: source.kind, app: source.app, widgetKey: null, ref: null };
  }
}

/** Two widgets with the same key show the same thing. */
export function widgetSourceKey(columns: WidgetSourceColumns): string {
  return JSON.stringify([columns.kind, columns.app, columns.widgetKey, columns.ref]);
}

const shapeText = z.string().transform((text) => text.slice(0, WIDGET_LIMITS.textChars));
const finite = z.number().finite();

function firstItems<T>(items: readonly T[]): T[] {
  return items.slice(0, WIDGET_LIMITS.listItems);
}

const statInput = z
  .union([finite, z.object({ value: finite, caption: shapeText.optional() })])
  .transform((stat) => {
    if (typeof stat === "number") return { value: stat, caption: null };
    return { value: stat.value, caption: stat.caption ?? null };
  });
const listInput = z
  .array(z.object({ title: shapeText, subtitle: shapeText.optional() }))
  .transform((items) =>
    firstItems(items).map((item) => ({ title: item.title, subtitle: item.subtitle ?? null })),
  );
const checklistInput = z
  .array(z.object({ title: shapeText, done: z.boolean() }))
  .transform(firstItems);
const actionInput = z
  .object({ label: shapeText, hint: shapeText.optional() })
  .transform((action) => ({ label: action.label, hint: action.hint ?? null }));

/**
 * Reads an app operation's untrusted output as a shape's data: long text is cut, long lists are
 * shortened and fields the shape does not name are dropped.
 */
export const widgetDataInputSchema = z.discriminatedUnion("shape", [
  z.object({ shape: z.literal(WIDGET_SHAPE.stat), data: statInput }),
  z.object({ shape: z.literal(WIDGET_SHAPE.list), data: listInput }),
  z.object({ shape: z.literal(WIDGET_SHAPE.checklist), data: checklistInput }),
  z.object({ shape: z.literal(WIDGET_SHAPE.action), data: actionInput }),
]);

const text = z.string().max(WIDGET_LIMITS.textChars);
const nullableText = text.nullable();
const items = <T extends z.ZodType>(item: T) => z.array(item).max(WIDGET_LIMITS.listItems);

/** The data of an app widget as the host sends it to a surface. */
export const widgetDataSchema = z.discriminatedUnion("shape", [
  z.object({
    shape: z.literal(WIDGET_SHAPE.stat),
    data: z.object({ value: z.number(), caption: nullableText }),
  }),
  z.object({
    shape: z.literal(WIDGET_SHAPE.list),
    data: items(z.object({ title: text, subtitle: nullableText })),
  }),
  z.object({
    shape: z.literal(WIDGET_SHAPE.checklist),
    data: items(z.object({ title: text, done: z.boolean() })),
  }),
  z.object({
    shape: z.literal(WIDGET_SHAPE.action),
    data: z.object({ label: text, hint: nullableText }),
  }),
]);
export type WidgetData = z.infer<typeof widgetDataSchema>;

const sizeList = z.array(z.enum(WIDGET_SIZES));
const namedSource = z.object({ id: z.string(), name: z.string() });

/** One widget on a home as the host sends it to every surface. */
export const homeWidgetSchema = z.object({
  id: z.string(),
  kind: z.enum(WIDGET_KINDS),
  app: z.string(),
  key: z.string().nullable(),
  ref: z.string().nullable(),
  size: z.enum(WIDGET_SIZES),
  position: z.number(),
  available: z.boolean(),
  sizes: sizeList,
  title: z.string().nullable(),
  shape: z.enum(WIDGET_SHAPES).nullable(),
  sensitive: z.boolean(),
});
export type HomeWidget = z.infer<typeof homeWidgetSchema>;

/** What a member may place on home. */
export const widgetGallerySchema = z.object({
  hostCards: z.array(z.enum(HOST_CARDS)),
  appWidgets: z.array(
    z.object({
      app: z.string(),
      appName: z.string(),
      key: z.string(),
      title: z.string(),
      shape: z.enum(WIDGET_SHAPES),
      sizes: sizeList,
    }),
  ),
  appTiles: z.array(namedSource),
  spaces: z.array(namedSource),
});
export type WidgetGallery = z.infer<typeof widgetGallerySchema>;

export const WIDGET_CONTENT_TYPES = ["app", "page", "hidden", "unavailable", "failed"] as const;
export type WidgetContentType = (typeof WIDGET_CONTENT_TYPES)[number];
export const WIDGET_CONTENT_TYPE = {
  app: "app",
  page: "page",
  hidden: "hidden",
  unavailable: "unavailable",
  failed: "failed",
} as const satisfies Record<WidgetContentType, WidgetContentType>;

/** What a widget shows now: an app's data, a page's opening text, or why there is none. */
export const widgetContentSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal(WIDGET_CONTENT_TYPE.app), value: widgetDataSchema }),
  z.object({
    type: z.literal(WIDGET_CONTENT_TYPE.page),
    excerpt: z.string().max(WIDGET_LIMITS.excerptChars),
  }),
  z.object({ type: z.literal(WIDGET_CONTENT_TYPE.hidden) }),
  z.object({ type: z.literal(WIDGET_CONTENT_TYPE.unavailable) }),
  z.object({ type: z.literal(WIDGET_CONTENT_TYPE.failed) }),
]);
export type WidgetContent = z.infer<typeof widgetContentSchema>;

export const homeContentSchema = z.object({
  data: z.array(z.object({ widgetId: z.string(), content: widgetContentSchema })),
});
export type HomeContent = z.infer<typeof homeContentSchema>;
