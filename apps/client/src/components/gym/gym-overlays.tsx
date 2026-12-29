"use client";

import { GYM_PARAMS, readExerciseForm, readId } from "@/features/gym/params";
import { useOverlay } from "@/lib/use-overlay";
import { ExerciseFormDialog } from "./exercise-form-dialog";
import { ExerciseSheet } from "./exercise-sheet";

/** The Gym's own overlays, opened by the URL: ?exercise=<id> and ?exercise-form[=<id>]. */
export function GymOverlays() {
  const detail = useOverlay(GYM_PARAMS.exercise);
  const form = useOverlay(GYM_PARAMS.exerciseForm);
  const exerciseId = readId(detail.params, GYM_PARAMS.exercise);
  const target = readExerciseForm(form.params);
  return (
    <>
      {exerciseId === null ? null : (
        <ExerciseSheet
          exerciseId={exerciseId}
          key={exerciseId}
          onClose={detail.close}
          onEdit={() => detail.swapTo(GYM_PARAMS.exerciseForm, exerciseId)}
        />
      )}
      {target === null ? null : (
        <ExerciseFormDialog
          exerciseId={target.exerciseId}
          key={target.exerciseId ?? "new"}
          onClose={form.close}
          onSaved={(id) => form.swapTo(GYM_PARAMS.exercise, id)}
        />
      )}
    </>
  );
}
