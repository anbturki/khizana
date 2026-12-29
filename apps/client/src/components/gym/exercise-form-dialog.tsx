"use client";

import { DialogContent, DialogRoot, DialogTitle } from "@anbase/components";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { draftOf, EMPTY_DRAFT } from "@/features/gym/exercise-draft";
import { useExercise } from "@/features/gym/hooks";
import { ExerciseForm } from "./exercise-form";

// Bounded by the window with a margin, so the form scrolls inside it; no viewport units.
const CONTENT_CLASS = "max-w-xl gap-5 bg-card shadow-(--shadow-float)";
const MAX_HEIGHT = "calc(100% - 3rem)";

export interface ExerciseFormDialogProps {
  readonly exerciseId: string | null;
  readonly onClose: () => void;
  readonly onSaved: (exerciseId: string) => void;
}

export function ExerciseFormDialog({ exerciseId, onClose, onSaved }: ExerciseFormDialogProps) {
  return (
    <DialogRoot onOpenChange={(open) => open || onClose()} open>
      <DialogContent aria-describedby={undefined} className={CONTENT_CLASS} maxHeight={MAX_HEIGHT}>
        {exerciseId === null ? (
          <ExerciseForm draft={EMPTY_DRAFT} exercise={null} onSaved={onSaved} />
        ) : (
          <EditExercise exerciseId={exerciseId} onSaved={onSaved} />
        )}
      </DialogContent>
    </DialogRoot>
  );
}

function EditExercise({
  exerciseId,
  onSaved,
}: {
  exerciseId: string;
  onSaved: (id: string) => void;
}) {
  const t = useTranslations("gym.form");
  const exercise = useExercise(exerciseId);
  if (exercise.isPending) {
    return (
      <>
        <DialogTitle className="sr-only">{t("editTitle")}</DialogTitle>
        <LoadingRegion label={t("loading")} />
      </>
    );
  }
  if (exercise.isError) {
    return (
      <>
        <DialogTitle className="sr-only">{t("editTitle")}</DialogTitle>
        <ErrorRegion error={exercise.error} onRetry={() => exercise.refetch()} />
      </>
    );
  }
  const saved = exercise.data.exercise;
  return <ExerciseForm draft={draftOf(saved)} exercise={saved} onSaved={onSaved} />;
}
