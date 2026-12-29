"use client";

import { Button } from "@anbase/components";
import { ApiError } from "@anbase/query";
import { useTranslations } from "next-intl";
import type { ExerciseDetail } from "@/features/gym/api";
import { useArchiveExercise, useDeleteExercise } from "@/features/gym/hooks";

const CONFLICT = 409;

export interface ExerciseActionsProps {
  readonly exercise: ExerciseDetail;
  readonly onEdit: () => void;
  readonly onDeleted: () => void;
}

/** Edit, archive (keeps history), and delete, which the api refuses once there is history. */
export function ExerciseActions({ exercise, onEdit, onDeleted }: ExerciseActionsProps) {
  const t = useTranslations("gym.exercise");
  const archive = useArchiveExercise();
  const remove = useDeleteExercise();
  const refused = remove.error instanceof ApiError && remove.error.status === CONFLICT;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={onEdit} size="lg" type="button">
          {t("edit")}
        </Button>
        <Button
          disabled={archive.isPending}
          onClick={() => archive.mutate({ exerciseId: exercise.id, archived: !exercise.archived })}
          size="lg"
          type="button"
          variant="secondary"
        >
          {t(exercise.archived ? "unarchive" : "archive")}
        </Button>
        {exercise.hasHistory ? null : (
          <Button
            disabled={remove.isPending}
            onClick={() => remove.mutate(exercise.id, { onSuccess: onDeleted })}
            size="lg"
            type="button"
            variant="ghost"
          >
            {t("delete")}
          </Button>
        )}
      </div>
      {exercise.hasHistory ? (
        <p className="text-muted-foreground text-sm">{t("hasHistory")}</p>
      ) : null}
      <p aria-live="polite" className="text-destructive text-sm empty:hidden">
        {refused ? t("deleteRefused") : null}
        {remove.isError && !refused ? t("deleteFailed") : null}
        {archive.isError ? t("archiveFailed") : null}
      </p>
    </div>
  );
}
