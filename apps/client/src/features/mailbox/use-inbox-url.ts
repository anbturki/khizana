"use client";

import { useSearchParams } from "next/navigation";
import { withoutParam, withParam } from "@/lib/overlay-url";
import { type InboxFilterParam, type InboxFilters, readInboxFilters } from "./params";

export interface InboxUrl {
  readonly filters: InboxFilters;
  /** Changes one filter in place, without a new history entry; null removes it. */
  readonly setFilter: (param: InboxFilterParam, value: string | null) => void;
}

// Next.js syncs useSearchParams with native replaceState, so a filter changes without a server
// round trip (see use-overlay.ts).
export function useInboxUrl(): InboxUrl {
  const filters = readInboxFilters(new URLSearchParams(useSearchParams().toString()));

  function setFilter(param: InboxFilterParam, value: string | null) {
    const current = window.location.search;
    const query = value === null ? withoutParam(current, param) : withParam(current, param, value);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query}${window.location.hash}`,
    );
  }

  return { filters, setFilter };
}
