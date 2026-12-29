"use client";

import { SECTION_KINDS, type SectionKind, type Weekday } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import type { PlanDay, PlanView } from "@/features/gym/api";
import { useExercises } from "@/features/gym/hooks";
import { muscleGroupNames } from "@/features/gym/library-filter";
import { Chip, ChipRow } from "./chips";
import { DayHead } from "./day-head";
import { PlannerSection } from "./planner-section";
import { GYM_TONE } from "./tone";

export interface PlannerDayProps {
  readonly plan: PlanView;
  readonly day: PlanDay | null;
  readonly weekday: Weekday;
  readonly section: SectionKind;
  readonly onSection: (section: SectionKind) => void;
}

export function PlannerDay({ plan, day, weekday, section, onSection }: PlannerDayProps) {
  const t = useTranslations("gym.planner");
  const exercises = useExercises().data?.exercises ?? [];
  const items = day?.sections.flatMap((entry) => entry.items) ?? [];
  const groups = muscleGroupNames(
    items.map((item) => item.exerciseId),
    exercises,
  );
  return (
    <>
      <DayHead
        day={day}
        key={`${weekday}-${day?.label}-${day?.rest}`}
        planId={plan.id}
        weekday={weekday}
      >
        <ChipRow>
          {groups.map((name, index) => (
            <Chip key={name} tone={index === 0 ? GYM_TONE.soft : undefined}>
              {name}
            </Chip>
          ))}
        </ChipRow>
      </DayHead>
      {day === null ? <p className="text-muted-foreground">{t("dayMissing")}</p> : null}
      {day?.rest ? <p className="text-muted-foreground">{t("restDay")}</p> : null}
      {day === null || day.rest ? null : (
        <div className="flex flex-col gap-7">
          {SECTION_KINDS.map((kind) => (
            <PlannerSection
              active={kind === section}
              exercises={exercises}
              items={day.sections.find((entry) => entry.section === kind)?.items ?? []}
              key={kind}
              onPick={() => onSection(kind)}
              planId={plan.id}
              section={kind}
              weekday={weekday}
            />
          ))}
        </div>
      )}
    </>
  );
}
