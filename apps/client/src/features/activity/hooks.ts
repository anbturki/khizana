"use client";

import type { ApiError } from "@anbase/query";
import { type InfiniteData, type QueryKey, useInfiniteQuery } from "@tanstack/react-query";
import { unwrapPort } from "@/lib/query";
import { type ActivityPage, activityApi } from "./api";
import { activityKeys } from "./keys";

export { activityKeys };

type Cursor = string | undefined;

function nextCursor(page: ActivityPage): Cursor {
  if (!page.hasMore || page.nextCursor === null) return undefined;
  return page.nextCursor;
}

// @anbase/query has no paged hook; this reuses its unwrap port so errors
// surface as the same ApiError every other query throws.
export function useActivity(workspaceId: string) {
  return useInfiniteQuery<ActivityPage, ApiError, InfiniteData<ActivityPage>, QueryKey, Cursor>({
    queryKey: activityKeys.detail(workspaceId),
    initialPageParam: undefined,
    queryFn: async ({ pageParam }) =>
      unwrapPort.unwrap<ActivityPage>(await activityApi.page(workspaceId, pageParam)),
    getNextPageParam: nextCursor,
  });
}
