"use client";

import { useTranslations } from "next-intl";
import { FilterField } from "@/components/layout/filter-field";
import { FilterMenu } from "@/components/layout/filter-menu";
import { SegmentedToggle } from "@/components/layout/segmented-toggle";
import {
  type ActivityFilter,
  ANY,
  CHANNEL_FILTERS,
  RESULT_FILTERS,
  WHEN_FILTERS,
  WHO_FILTERS,
} from "@/features/activity/activity-filters";

export interface ActivitySummary {
  readonly today: number;
  readonly failed: number;
}

export interface ActivityHeaderProps {
  readonly summary: ActivitySummary | null;
  readonly filter: ActivityFilter;
  readonly onFilter: (next: ActivityFilter) => void;
  readonly apps: readonly string[];
}

/** Title with today's count, the search, Who, and the Channel, App, Result and When menus. */
export function ActivityHeader({ summary, filter, onFilter, apps }: ActivityHeaderProps) {
  const t = useTranslations("activity");
  const appOptions = [ANY, ...apps];
  const anyLabel = t("filters.any");

  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
      <h1 className="font-bold text-xl">{t("title")}</h1>
      {summary === null ? null : (
        <span className="text-muted-foreground text-sm">
          {t("summary", { today: summary.today, failed: summary.failed })}
        </span>
      )}
      <span className="flex-1" />
      <FilterField
        className="w-full md:w-56"
        label={t("filters.search")}
        onChange={(text) => onFilter({ ...filter, text })}
        value={filter.text}
      />
      <SegmentedToggle
        label={t("filters.who")}
        labelOf={(who) => t(`filters.whoOptions.${who}`)}
        onChange={(who) => onFilter({ ...filter, who })}
        options={WHO_FILTERS}
        value={filter.who}
      />
      <div className="flex flex-wrap items-center gap-2">
        <FilterMenu
          label={t("filters.channel")}
          labelOf={(channel) => (channel === ANY ? anyLabel : t(`sources.${channel}`))}
          onChange={(channel) => onFilter({ ...filter, channel })}
          options={CHANNEL_FILTERS}
          value={filter.channel}
        />
        <FilterMenu
          label={t("filters.app")}
          labelOf={(app) => (app === ANY ? anyLabel : app)}
          onChange={(app) => onFilter({ ...filter, app })}
          options={appOptions}
          value={filter.app}
        />
        <FilterMenu
          label={t("filters.result")}
          labelOf={(result) => (result === ANY ? anyLabel : t(`filters.results.${result}`))}
          onChange={(result) => onFilter({ ...filter, result })}
          options={RESULT_FILTERS}
          value={filter.result}
        />
        <FilterMenu
          label={t("filters.when")}
          labelOf={(when) => t(`filters.whenOptions.${when}`)}
          onChange={(when) => onFilter({ ...filter, when })}
          options={WHEN_FILTERS}
          value={filter.when}
        />
      </div>
    </header>
  );
}
