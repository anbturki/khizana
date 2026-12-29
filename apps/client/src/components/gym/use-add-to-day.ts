"use client";

import type { MeasurementUnit, SectionKind, Weekday } from "@khizana/mini-app-gym";
import type { ExerciseSummary, SaveExerciseInput } from "@/features/gym/api";
import { useSaveExercise, useSaveItem } from "@/features/gym/hooks";
import { STARTING_TARGET, startingMeasure } from "@/features/gym/measure";

type NewExercise = Pick<SaveExerciseInput, "name" | "unit" | "muscleGroups">;

/** Adds an exercise to a section of a plan day with a starting target, creating it first if new. */
export function useAddToDay(planId: string, weekday: Weekday, section: SectionKind) {
  const saveItem = useSaveItem();
  const saveExercise = useSaveExercise();

  async function addItem(exerciseId: string, unit: MeasurementUnit) {
    await saveItem.mutateAsync({
      planId,
      weekday,
      section,
      exerciseId,
      sets: STARTING_TARGET.sets,
      ...startingMeasure(unit),
    });
  }

  async function createAndAdd(input: NewExercise) {
    const { exercise } = await saveExercise.mutateAsync(input);
    await addItem(exercise.id, input.unit);
  }

  return {
    addExisting: (exercise: ExerciseSummary) =>
      void addItem(exercise.id, exercise.unit).catch(() => undefined),
    createAndAdd,
    pending: saveItem.isPending || saveExercise.isPending,
    failed: saveItem.isError || saveExercise.isError,
  };
}

export type AddToDay = ReturnType<typeof useAddToDay>;
