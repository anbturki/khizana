import { type ListEnvelope, toListEnvelope } from "@anbase/db";

/** A list with a hard cap (the catalog, one row per app, ranked search hits): always one page. */
export function singlePage<T>(items: readonly T[]): ListEnvelope<T> {
  return toListEnvelope({ items: [...items], hasMore: false, nextCursor: null });
}
