import { cn } from "@anbase/ui";
import type { Weekday } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import type { PlanDay } from "@/features/gym/api";
import type { WeekSlot } from "@/features/gym/week";
import { GYM_TONE } from "./tone";

export interface WeekStripProps {
  readonly slots: readonly WeekSlot<PlanDay>[];
  readonly today: Weekday;
}

const isTraining = (slot: WeekSlot<PlanDay>) => slot.day !== null && !slot.day.rest;

/** The week at a glance: a dot on each training day, today in the accent. */
export function WeekStrip({ slots, today }: WeekStripProps) {
  const t = useTranslations("gym");
  return (
    <ol aria-label={t("week.stripLabel")} className="flex gap-1.5">
      {slots.map((slot) => {
        const current = slot.weekday === today;
        const name = t(`weekdays.${slot.weekday}`);
        return (
          <li
            aria-current={current ? "date" : undefined}
            aria-label={isTraining(slot) ? t("week.trainingDay", { day: name }) : name}
            className={cn(
              "flex min-h-16 flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl",
              current ? GYM_TONE.strong : GYM_TONE.quiet,
            )}
            key={slot.weekday}
          >
            <span aria-hidden className="font-semibold text-xs">
              {t(`weekdayLetters.${slot.weekday}`)}
            </span>
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full",
                isTraining(slot) ? "bg-current" : "bg-transparent",
              )}
            />
          </li>
        );
      })}
    </ol>
  );
}
