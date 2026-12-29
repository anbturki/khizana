"use client";

import { Input, Label } from "@anbase/components";
import type { SectionKind, Weekday } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { useId } from "react";
import type { PlanDay } from "@/features/gym/api";
import { useExercises, useMuscleGroups } from "@/features/gym/hooks";
import { filterExercises, hasName } from "@/features/gym/library-filter";
import { GYM_PARAMS, readId, readSearch } from "@/features/gym/params";
import { useOverlay } from "@/lib/use-overlay";
import { MuscleFilter } from "./muscle-filter";
import { PickerCreate } from "./picker-create";
import { PickerRows } from "./picker-rows";
import { useAddToDay } from "./use-add-to-day";

export interface ExercisePickerProps {
  readonly planId: string;
  readonly weekday: Weekday;
  readonly day: PlanDay | null;
  readonly section: SectionKind;
}

/** The library beside the day: search, filter by muscle group, add to the chosen section or create. */
export function ExercisePicker({ planId, weekday, day, section }: ExercisePickerProps) {
  const t = useTranslations("gym");
  const searchId = useId();
  const exercises = useExercises().data?.exercises ?? [];
  const groups = useMuscleGroups().data?.muscleGroups ?? [];
  const search = useOverlay(GYM_PARAMS.search);
  const group = useOverlay(GYM_PARAMS.group);
  const add = useAddToDay(planId, weekday, section);
  const text = readSearch(search.params);
  const groupId = readId(search.params, GYM_PARAMS.group);
  const shown = filterExercises(exercises, { text, muscleGroupId: groupId, showArchived: false });
  const canAdd = day !== null && !day.rest;
  const canCreate =
    canAdd &&
    text.trim() !== "" &&
    !hasName(
      exercises.map((e) => e.name),
      text,
    );

  return (
    <section aria-labelledby={`${searchId}-title`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold" id={`${searchId}-title`}>
          {t("picker.title")}
        </h3>
        <p className="text-muted-foreground text-xs">
          {canAdd ? t("picker.addTo", { section: t(`sections.${section}`) }) : t("picker.needDay")}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label className="text-muted-foreground text-xs" htmlFor={searchId}>
          {t("library.search")}
        </Label>
        <Input
          id={searchId}
          onChange={(e) => search.replace(e.target.value)}
          placeholder={t("library.searchPlaceholder")}
          size="lg"
          type="search"
          value={text}
        />
      </div>
      <MuscleFilter
        groups={groups}
        onGroup={(id) => (id === null ? group.close() : group.replace(id))}
        selected={groupId}
      />
      {canCreate ? (
        <PickerCreate
          add={add}
          muscleGroup={groups.find((candidate) => candidate.id === groupId)?.name}
          name={text.trim()}
          onCreated={() => search.close()}
          section={section}
        />
      ) : null}
      <PickerNote empty={exercises.length === 0} noMatch={shown.length === 0} />
      <PickerRows disabled={!canAdd || add.pending} exercises={shown} onAdd={add.addExisting} />
      {add.failed ? (
        <p className="text-destructive text-sm" role="alert">
          {t("common.saveFailed")}
        </p>
      ) : null}
    </section>
  );
}

function PickerNote({ empty, noMatch }: { empty: boolean; noMatch: boolean }) {
  const t = useTranslations("gym.picker");
  if (empty) return <p className="text-muted-foreground text-sm">{t("empty")}</p>;
  if (noMatch) return <p className="text-muted-foreground text-sm">{t("noMatch")}</p>;
  return null;
}
