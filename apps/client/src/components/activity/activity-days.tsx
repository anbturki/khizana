"use client";

import { Button } from "@anbase/components";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { RowWords } from "@/components/activity/use-row-words";
import { DAY_MS, groupByDay } from "@/features/activity/activity-filters";
import type { ActivityItem } from "@/features/activity/api";
import { OVERLAY_PARAMS, readPatternParam } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { ActivityRow } from "./activity-row";

const DAY_KEY_FORMAT = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
// Audit ids are opaque to the client; anything outside this shape in the URL is ignored.
const EVENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The calendar day an instant falls on in the member's time zone, as a comparable key. */
export function useDayOf(): (date: Date) => string {
  const format = useFormatter();
  return (date) => format.dateTime(date, DAY_KEY_FORMAT);
}

function useDayLabel(): (first: ActivityItem, key: string) => string {
  const t = useTranslations("activity");
  const format = useFormatter();
  const now = useNow();
  const dayOf = useDayOf();
  const today = dayOf(now);
  const yesterday = dayOf(new Date(now.getTime() - DAY_MS));
  return (first, key) => {
    if (key === today) return t("today");
    if (key === yesterday) return t("yesterday");
    return format.dateTime(new Date(first.at), {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  };
}

/** Which row's details are open: `?event=<id>`, so the open event survives a refresh. */
function useOpenEvent() {
  const overlay = useOverlay(OVERLAY_PARAMS.activityEvent);
  const openId = readPatternParam(overlay.params, OVERLAY_PARAMS.activityEvent, EVENT_ID);
  function toggle(id: string) {
    if (openId === id) overlay.close();
    else if (openId === null) overlay.open(id);
    else overlay.replace(id);
  }
  return { openId, toggle };
}

export interface ActivityDaysProps {
  readonly items: readonly ActivityItem[];
  readonly words: RowWords;
  readonly hasMore: boolean;
  readonly isLoadingMore: boolean;
  readonly onLoadMore: () => void;
}

/** The feed as one sheet: a heading per day, one line per event, then "Load more". */
export function ActivityDays({
  items,
  words,
  hasMore,
  isLoadingMore,
  onLoadMore,
}: ActivityDaysProps) {
  const t = useTranslations("activity");
  const dayOf = useDayOf();
  const dayLabel = useDayLabel();
  const { openId, toggle } = useOpenEvent();
  const days = groupByDay(items, (item) => dayOf(new Date(item.at)));

  return (
    <section aria-label={t("title")} className="flex flex-col rounded-2xl bg-card p-1">
      {days.map((day) => {
        const first = day.items[0];
        if (first === undefined) return null;
        return (
          <div className="flex flex-col" key={day.key}>
            <h2 className="flex h-[30px] items-center gap-2 px-2.5 font-semibold text-muted-foreground text-xs uppercase tracking-wider">
              {dayLabel(first, day.key)}
              <span className="font-normal normal-case tracking-normal">{day.items.length}</span>
            </h2>
            <ul className="flex flex-col">
              {day.items.map((item) => (
                <ActivityRow
                  expanded={openId === item.id}
                  item={item}
                  key={item.id}
                  onToggle={() => toggle(item.id)}
                  words={words}
                />
              ))}
            </ul>
          </div>
        );
      })}
      {hasMore ? (
        <Button
          className="justify-start self-start text-primary-text"
          disabled={isLoadingMore}
          onClick={onLoadMore}
          size="sm"
          type="button"
          variant="ghost"
        >
          {isLoadingMore ? t("loadingMore") : t("loadMore")}
        </Button>
      ) : null}
    </section>
  );
}
