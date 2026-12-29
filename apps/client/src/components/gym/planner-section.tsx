"use client";

import { Button } from "@anbase/components";
import type { SectionKind, Weekday } from "@khizana/mini-app-gym";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ExerciseSummary, PlanItem } from "@/features/gym/api";
import { PlannerItem } from "./planner-item";
import { GYM_TONE } from "./tone";

export interface PlannerSectionProps {
  readonly planId: string;
  readonly weekday: Weekday;
  readonly section: SectionKind;
  readonly items: readonly PlanItem[];
  readonly exercises: readonly ExerciseSummary[];
  readonly active: boolean;
  readonly onPick: () => void;
}

export function PlannerSection({
  planId,
  weekday,
  section,
  items,
  exercises,
  active,
  onPick,
}: PlannerSectionProps) {
  const t = useTranslations("gym");
  const name = t(`sections.${section}`);
  return (
    <section aria-label={name} className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.08em]">
          {name}
        </h3>
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground text-xs">
            {t("planner.count", { count: items.length })}
          </span>
          <Button
            aria-pressed={active}
            className={active ? GYM_TONE.soft : undefined}
            onClick={onPick}
            size="sm"
            type="button"
            variant="ghost"
          >
            <Plus aria-hidden />
            {t("planner.addTo", { section: name })}
          </Button>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("planner.sectionEmpty")}</p>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {items.map((item, index) => (
            <PlannerItem
              exercise={exercises.find((exercise) => exercise.id === item.exerciseId)}
              item={item}
              key={`${item.id}-${item.target.sets}-${item.target.reps}-${item.target.seconds}-${item.target.weight}`}
              number={index + 1}
              planId={planId}
              weekday={weekday}
            />
          ))}
        </ol>
      )}
    </section>
  );
}
