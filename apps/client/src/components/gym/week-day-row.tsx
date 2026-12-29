"use client";

import { cn } from "@anbase/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { PlanDay } from "@/features/gym/api";
import { useExercises } from "@/features/gym/hooks";
import { muscleGroupNames } from "@/features/gym/library-filter";
import type { WeekSlot } from "@/features/gym/week";
import { GYM_TONE } from "./tone";
import { useGymLabels } from "./use-gym-labels";

export interface WeekDayRowProps {
  readonly slot: WeekSlot<PlanDay>;
  readonly today: boolean;
  readonly href: string;
}

function itemsOf(day: PlanDay | null) {
  return day?.sections.flatMap((section) => section.items) ?? [];
}

function rowTone(day: PlanDay | null, today: boolean): string {
  if (today) return GYM_TONE.soft;
  if (day === null || day.rest) return "bg-transparent";
  return "bg-card";
}

export function WeekDayRow({ slot, today, href }: WeekDayRowProps) {
  const t = useTranslations("gym");
  const labels = useGymLabels();
  const exercises = useExercises().data?.exercises ?? [];
  const { day } = slot;
  const items = itemsOf(day);
  const groups = muscleGroupNames(
    items.map((item) => item.exerciseId),
    exercises,
  ).join(", ");
  const title = labels.dayTitle(day);
  return (
    <li>
      <Link
        aria-current={today ? "date" : undefined}
        className={cn(
          "flex min-h-12 items-center gap-3 rounded-xl px-3 py-2",
          FOCUS_RING,
          rowTone(day, today),
        )}
        href={href}
      >
        <span className="w-10 shrink-0 font-bold text-lg">
          {t(`weekdaysShort.${slot.weekday}`)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold">{title}</span>
          {groups === "" ? null : <span className="text-sm opacity-80">{groups}</span>}
        </span>
        {items.length === 0 ? null : (
          <span className="shrink-0 font-semibold text-xs opacity-80">
            {t("week.exerciseCount", { count: items.length })}
          </span>
        )}
      </Link>
    </li>
  );
}
