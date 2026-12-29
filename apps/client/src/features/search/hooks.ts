"use client";

import { createQueryKeyFactory } from "@anbase/query";
import { useApiQuery } from "@/lib/query";
import { type SearchResults, searchApi } from "./api";

export const searchKeys = createQueryKeyFactory("search");

export function useSearch(workspaceId: string, text: string) {
  return useApiQuery<SearchResults>({
    queryKey: searchKeys.list({ workspaceId, text }),
    queryFn: () => searchApi.search(workspaceId, text),
    enabled: text !== "",
  });
}
