"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import {
  agendaDays,
  type CalendarDay,
  dateOf,
  localToday,
  monthGrid,
  shiftMonth,
} from "@/features/work/calendar";
import { WORK_PARAMS } from "@/features/work/params";
import type { TaskRow } from "@/features/work/rows";
import { useOverlay } from "@/lib/use-overlay";
import { Quiet } from "./screen";
import { TaskRowItem } from "./task-list";
import { StatusDot } from "./task-marks";
import { WORK_SURFACE, WORK_TONE } from "./tone";

// A Monday-first week, only to print the weekday names in the member's language.
const WEEKDAY_SAMPLE = [
  "2024-01-01",
  "2024-01-02",
  "2024-01-03",
  "2024-01-04",
  "2024-01-05",
  "2024-01-06",
  "2024-01-07",
];

export interface TaskCalendarProps {
  readonly month: string;
  readonly rows: readonly TaskRow[];
  readonly onMonth: (month: string) => void;
}

/** A month grid from `md` up; on a phone the same month reads as an agenda of days with tasks. */
export function TaskCalendar({ month, rows, onMonth }: TaskCalendarProps) {
  const t = useTranslations("work.calendar");
  const format = useFormatter();
  const undated = rows.filter((row) => row.due === null).length;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-1">
        <Button
          aria-label={t("previous")}
          onClick={() => onMonth(shiftMonth(month, -1))}
          size="icon"
          type="button"
          variant="ghost"
        >
          <ChevronLeft aria-hidden />
        </Button>
        <h3 className="min-w-0 flex-1 text-center font-medium text-sm">
          {format.dateTime(dateOf(`${month}-01`), {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </h3>
        <Button
          aria-label={t("next")}
          onClick={() => onMonth(shiftMonth(month, 1))}
          size="icon"
          type="button"
          variant="ghost"
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <MonthGrid month={month} rows={rows} />
      <Agenda month={month} rows={rows} />
      {undated === 0 ? null : (
        <p className="px-1 text-muted-foreground text-xs">{t("undated", { count: undated })}</p>
      )}
    </div>
  );
}

function MonthGrid({ month, rows }: { month: string; rows: readonly TaskRow[] }) {
  const format = useFormatter();
  const weeks = monthGrid(month, rows);
  return (
    <div className="hidden min-h-0 flex-1 flex-col gap-1 md:flex">
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_SAMPLE.map((sample) => (
          <span className="px-1.5 text-muted-foreground text-xs" key={sample}>
            {format.dateTime(dateOf(sample), { weekday: "short", timeZone: "UTC" })}
          </span>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 grid-cols-7 gap-1"
        style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(5rem, 1fr))` }}
      >
        {weeks.flat().map((day) => (
          <DayCell day={day} key={day.date} />
        ))}
      </div>
    </div>
  );
}

function DayCell({ day }: { day: CalendarDay }) {
  const task = useOverlay(WORK_PARAMS.task);
  const today = day.date === localToday();
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-col gap-0.5 overflow-hidden p-1",
        WORK_SURFACE.row,
        !day.inMonth && "bg-muted/40 text-muted-foreground",
      )}
    >
      <span className={cn("self-start rounded px-1 text-xs tabular-nums", today && WORK_TONE.soft)}>
        {Number(day.date.slice(8))}
      </span>
      {day.tasks.map((row) => (
        <button
          className={cn(
            "flex min-w-0 items-center gap-1 rounded px-1 text-left text-xs hover:bg-muted",
            FOCUS_RING,
          )}
          key={row.key}
          onClick={() => task.open(row.key)}
          type="button"
        >
          <StatusDot category={row.category} />
          <span className="truncate">{row.title}</span>
        </button>
      ))}
    </div>
  );
}

function Agenda({ month, rows }: { month: string; rows: readonly TaskRow[] }) {
  const t = useTranslations("work.calendar");
  const format = useFormatter();
  const days = agendaDays(month, rows);
  if (days.length === 0) {
    return (
      <div className="flex flex-1 md:hidden">
        <Quiet>{t("empty")}</Quiet>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 md:hidden">
      {days.map((day) => (
        <section className="flex flex-col gap-1" key={day.date}>
          <h4 className="px-1 font-medium text-muted-foreground text-xs">
            {format.dateTime(dateOf(day.date), {
              weekday: "short",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })}
          </h4>
          <ul className="flex flex-col gap-1">
            {day.tasks.map((row) => (
              <TaskRowItem key={row.key} row={row} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
