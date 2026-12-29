"use client";

import { History, SearchX } from "lucide-react";
import { useNow, useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import {
  type ActivityFilter,
  appsIn,
  DEFAULT_ACTIVITY_FILTER,
  FAILURE,
  filterActivity,
} from "@/features/activity/activity-filters";
import type { ActivityItem } from "@/features/activity/api";
import { useActivity } from "@/features/activity/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { ActivityDays, useDayOf } from "./activity-days";
import { ActivityHeader, type ActivitySummary } from "./activity-header";
import { useRowWords } from "./use-row-words";

function summarise(
  items: readonly ActivityItem[],
  isToday: (item: ActivityItem) => boolean,
): ActivitySummary {
  const today = items.filter(isToday);
  return { today: today.length, failed: today.filter((item) => item.result === FAILURE).length };
}

/** Who did what in the workspace, newest first, grouped by day, narrowed on what has loaded. */
export function ActivityFeed() {
  const t = useTranslations("activity");
  const states = useTranslations("states");
  const { workspace, user } = useWorkspace();
  const activity = useActivity(workspace.id);
  const words = useRowWords();
  const now = useNow();
  const dayOf = useDayOf();
  const [filter, setFilter] = useState<ActivityFilter>(DEFAULT_ACTIVITY_FILTER);
  const items = activity.data?.pages.flatMap((page) => page.data) ?? [];
  const todayKey = dayOf(now);
  const isToday = (item: ActivityItem) => dayOf(new Date(item.at)) === todayKey;
  const summary: ActivitySummary | null = activity.isSuccess ? summarise(items, isToday) : null;
  const shown = filterActivity(items, filter, { userId: user.id, now, textOf: words.textOf });

  function body() {
    if (activity.isPending) return <LoadingRegion label={states("loading")} />;
    if (activity.isError) {
      return <ErrorRegion error={activity.error} onRetry={() => activity.refetch()} />;
    }
    if (items.length === 0) {
      return (
        <EmptyRegion description={t("emptyDescription")} icon={History} title={t("emptyTitle")} />
      );
    }
    if (shown.length === 0 && !activity.hasNextPage) {
      return (
        <EmptyRegion description={t("noMatchDescription")} icon={SearchX} title={t("noMatch")} />
      );
    }
    return (
      <ActivityDays
        hasMore={activity.hasNextPage}
        isLoadingMore={activity.isFetchingNextPage}
        items={shown}
        onLoadMore={() => activity.fetchNextPage()}
        words={words}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1100px] flex-1 flex-col gap-3">
      <ActivityHeader apps={appsIn(items)} filter={filter} onFilter={setFilter} summary={summary} />
      {body()}
    </div>
  );
}
