import { z } from "zod";
import { PAGE_MODE, PAGE_MODES, type PageMode } from "@/features/pages/use-page-mode";

export const TEXT_SIZES = ["small", "medium", "large"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export const TYPEFACES = ["sans", "serif", "mono"] as const;
export type Typeface = (typeof TYPEFACES)[number];

export const CONTENT_WIDTHS = ["narrow", "wide", "full"] as const;
export type ContentWidth = (typeof CONTENT_WIDTHS)[number];

export const DISPLAY_SCOPES = ["page", "all"] as const;
export type DisplayScope = (typeof DISPLAY_SCOPES)[number];
export const DISPLAY_SCOPE = { page: "page", all: "all" } as const satisfies Record<
  DisplayScope,
  DisplayScope
>;

export const DISPLAY_SECTIONS = ["showOutline", "showDetails", "showBacklinks"] as const;
export type DisplaySection = (typeof DISPLAY_SECTIONS)[number];

export interface PageDisplay {
  readonly textSize: TextSize;
  readonly typeface: Typeface;
  readonly width: ContentWidth;
  readonly showOutline: boolean;
  readonly showDetails: boolean;
  readonly showBacklinks: boolean;
  /** The mode a page opens in when the URL does not name one. */
  readonly openIn: PageMode;
}

export const DEFAULT_PAGE_DISPLAY: PageDisplay = {
  textSize: "medium",
  typeface: "sans",
  width: "full",
  showOutline: true,
  showDetails: true,
  showBacklinks: true,
  openIn: PAGE_MODE.read,
};

// Each field falls back on its own, so one bad or missing value never discards the rest.
const pageDisplaySchema = z.object({
  textSize: z.enum(TEXT_SIZES).catch(DEFAULT_PAGE_DISPLAY.textSize),
  typeface: z.enum(TYPEFACES).catch(DEFAULT_PAGE_DISPLAY.typeface),
  width: z.enum(CONTENT_WIDTHS).catch(DEFAULT_PAGE_DISPLAY.width),
  showOutline: z.boolean().catch(DEFAULT_PAGE_DISPLAY.showOutline),
  showDetails: z.boolean().catch(DEFAULT_PAGE_DISPLAY.showDetails),
  showBacklinks: z.boolean().catch(DEFAULT_PAGE_DISPLAY.showBacklinks),
  openIn: z.enum(PAGE_MODES).catch(DEFAULT_PAGE_DISPLAY.openIn),
}) satisfies z.ZodType<PageDisplay>;

/** What a device keeps: the setting for all pages, and a whole override per page that has one. */
export interface StoredDisplay {
  readonly all: PageDisplay;
  readonly pages: Readonly<Record<string, PageDisplay>>;
}

export const EMPTY_STORED_DISPLAY: StoredDisplay = { all: DEFAULT_PAGE_DISPLAY, pages: {} };

const storedDisplaySchema = z
  .object({
    all: pageDisplaySchema.catch(DEFAULT_PAGE_DISPLAY),
    pages: z.record(z.string(), pageDisplaySchema).catch({}),
  })
  .catch(EMPTY_STORED_DISPLAY) satisfies z.ZodType<StoredDisplay>;

/** Stored data in any shape, read as settings; anything unreadable falls back to the defaults. */
export function parseStoredDisplay(raw: unknown): StoredDisplay {
  return storedDisplaySchema.parse(raw);
}

/** The settings a page shows with: its own override, else the setting for all pages. */
export function resolvePageDisplay(stored: StoredDisplay, pageId: string): PageDisplay {
  return stored.pages[pageId] ?? stored.all;
}

export function hasPageOverride(stored: StoredDisplay, pageId: string): boolean {
  return Object.hasOwn(stored.pages, pageId);
}
