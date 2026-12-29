"use client";

import { useTranslations } from "next-intl";
import type { TodaySection } from "@/features/gym/api";
import { useCompleteItem, useExercises } from "@/features/gym/hooks";
import { SectionTitle } from "./screen";
import { TodayRow } from "./today-row";

export interface TodaySectionListProps {
  readonly sections: readonly TodaySection[];
  readonly date: string;
  readonly selected: string | null;
  readonly onSelect: (itemId: string) => void;
}

export function TodaySectionList({ sections, date, selected, onSelect }: TodaySectionListProps) {
  const t = useTranslations("gym");
  const complete = useCompleteItem();
  const exercises = useExercises().data?.exercises ?? [];
  const firstGroup = (exerciseId: string) =>
    exercises.find((exercise) => exercise.id === exerciseId)?.muscleGroups[0]?.name ?? "";

  return sections
    .filter((section) => section.entries.length > 0)
    .map((section) => (
      <section
        aria-label={t(`sections.${section.section}`)}
        className="flex flex-col gap-2.5"
        key={section.section}
      >
        <SectionTitle aside={t("today.sectionProgress", section.progress)}>
          {t(`sections.${section.section}`)}
        </SectionTitle>
        <ul className="flex flex-col gap-2.5">
          {section.entries.map((entry) => (
            <TodayRow
              entry={entry}
              expanded={entry.itemId === selected}
              key={entry.itemId}
              muscle={firstGroup(entry.exerciseId)}
              onSelect={() => onSelect(entry.itemId)}
              onToggle={() =>
                complete.mutate({ date, itemId: entry.itemId, completed: !entry.done })
              }
            />
          ))}
        </ul>
      </section>
    ));
}
