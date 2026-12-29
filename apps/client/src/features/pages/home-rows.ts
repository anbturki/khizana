import { PAGE_KINDS } from "@khizana/shared/host";
import type { PageTreeItem } from "./api";

export const KIND_FILTER_ALL = "all";
export const KIND_FILTERS = [KIND_FILTER_ALL, ...PAGE_KINDS] as const;
export type KindFilter = (typeof KIND_FILTERS)[number];

/** How many of a space's most recently edited pages show before "Show N more". */
export const ROWS_PER_SPACE = 5;

export interface HomeFilter {
  readonly kind: KindFilter;
  readonly text: string;
}

export interface HomeRow {
  readonly page: PageTreeItem;
  /** Titles from the space's top level down to the page's parent; the root page is the space. */
  readonly path: readonly string[];
}

export function isKindFilter(value: string): value is KindFilter {
  return KIND_FILTERS.some((filter) => filter === value);
}

function pathOf(page: PageTreeItem, byId: ReadonlyMap<string, PageTreeItem>): string[] {
  const titles: string[] = [];
  let parent = page.parentId === null ? undefined : byId.get(page.parentId);
  while (parent !== undefined && parent.parentId !== null) {
    titles.unshift(parent.title);
    parent = byId.get(parent.parentId);
  }
  return titles;
}

function matches(page: PageTreeItem, filter: HomeFilter, needle: string): boolean {
  if (page.archivedAt !== null) return false;
  if (filter.kind !== KIND_FILTER_ALL && page.kind !== filter.kind) return false;
  return page.title.toLowerCase().includes(needle);
}

function newestFirst(a: HomeRow, b: HomeRow): number {
  return Date.parse(b.page.updatedAt) - Date.parse(a.page.updatedAt);
}

/** A space's live pages that pass the filter, most recently edited first. */
export function homeRows(items: readonly PageTreeItem[], filter: HomeFilter): HomeRow[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const needle = filter.text.trim().toLowerCase();
  return items
    .filter((page) => matches(page, filter, needle))
    .map((page) => ({ page, path: pathOf(page, byId) }))
    .sort(newestFirst);
}

export function isFiltering(filter: HomeFilter): boolean {
  return filter.kind !== KIND_FILTER_ALL || filter.text.trim() !== "";
}
