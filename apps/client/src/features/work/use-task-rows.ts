"use client";

import type { ApiError } from "@anbase/query";
import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query";
import { useEffect } from "react";
import type { TaskRows } from "./api";
import { type TaskRow, toTaskRows } from "./rows";

export const TASK_PAGING = { more: "more", all: "all" } as const;
export type TaskPaging = (typeof TASK_PAGING)[keyof typeof TASK_PAGING];

/** Past this many rows a screen stops following the cursor and asks for a narrower filter. */
const ALL_ROWS_CAP = 1000;

type RowsPage = Pick<TaskRows, "columns" | "rows" | "total" | "next">;

export interface TaskRowsState {
  readonly rows: readonly TaskRow[];
  readonly total: number;
  readonly isPending: boolean;
  readonly error: ApiError | null;
  readonly refetch: () => void;
  readonly more: (() => void) | null;
  readonly capped: boolean;
}

/** Flattens cursor pages into rows: `more` pages on request, `all` follows the cursor up to the cap. */
export function useTaskRows<P extends RowsPage>(
  query: UseInfiniteQueryResult<InfiniteData<P>, ApiError>,
  paging: TaskPaging,
): TaskRowsState {
  const pages = query.data?.pages ?? [];
  const rows = pages.flatMap((page) => toTaskRows(page));
  const total = pages[0]?.total ?? 0;
  const followAll = paging === TASK_PAGING.all;
  const underCap = rows.length < ALL_ROWS_CAP;
  const { fetchNextPage, hasNextPage, isFetchingNextPage, isError } = query;
  const shouldFollow = followAll && underCap && hasNextPage && !isFetchingNextPage && !isError;
  const offersMore = !followAll && hasNextPage;

  useEffect(() => {
    if (shouldFollow) fetchNextPage();
  }, [shouldFollow, fetchNextPage]);

  function more() {
    if (!isFetchingNextPage) fetchNextPage();
  }

  return {
    rows,
    total,
    isPending: query.isPending,
    error: query.error,
    refetch: () => query.refetch(),
    more: offersMore ? more : null,
    capped: followAll && !underCap && rows.length < total,
  };
}
