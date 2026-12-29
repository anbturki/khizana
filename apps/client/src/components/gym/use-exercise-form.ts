"use client";

import { useState } from "react";
import type { ExerciseDraft } from "@/features/gym/exercise-draft";
import { useAddResource, useSaveExercise } from "@/features/gym/hooks";

/** The form's draft, and a save that stores the exercise and then each pending link. */
export function useExerciseForm(
  initial: ExerciseDraft,
  exerciseId: string | null,
  onSaved: (exerciseId: string) => void,
) {
  const [value, setValue] = useState(initial);
  const save = useSaveExercise();
  const addResource = useAddResource();

  function set(patch: Partial<ExerciseDraft>) {
    setValue((current) => ({ ...current, ...patch }));
  }

  async function persist() {
    const { links, ...fields } = value;
    const saved = await save.mutateAsync({
      ...fields,
      exerciseId: exerciseId ?? undefined,
      name: fields.name.trim(),
      muscleGroups: [...fields.muscleGroups],
      machines: [...fields.machines],
    });
    const savedId = saved.exercise.id;
    for (const link of links) await addResource.mutateAsync({ exerciseId: savedId, ...link });
    onSaved(savedId);
  }

  return {
    value,
    set,
    submit: () => void persist().catch(() => undefined),
    pending: save.isPending || addResource.isPending,
    failed: save.isError || addResource.isError,
  };
}
