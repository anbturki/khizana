"use client";

import { Button, Input, Label } from "@anbase/components";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useExercises, useMuscleGroups } from "@/features/gym/hooks";
import { filterExercises } from "@/features/gym/library-filter";
import { GYM_PARAMS, NEW_EXERCISE, readFlag, readId, readSearch } from "@/features/gym/params";
import { useOverlay } from "@/lib/use-overlay";
import { ExerciseRows } from "./exercise-rows";
import { MuscleFilter } from "./muscle-filter";

export function LibraryExercises() {
  const t = useTranslations("gym.library");
  const searchId = useId();
  const exercises = useExercises();
  const groups = useMuscleGroups();
  const search = useOverlay(GYM_PARAMS.search);
  const group = useOverlay(GYM_PARAMS.group);
  const archived = useOverlay(GYM_PARAMS.archived);
  const detail = useOverlay(GYM_PARAMS.exercise);
  const form = useOverlay(GYM_PARAMS.exerciseForm);

  if (exercises.isPending) return <LoadingRegion label={t("loading")} />;
  if (exercises.isError) {
    return <ErrorRegion error={exercises.error} onRetry={() => exercises.refetch()} />;
  }
  const all = exercises.data.exercises;
  if (all.length === 0) {
    return (
      <EmptyRegion
        action={
          <Button onClick={() => form.open(NEW_EXERCISE)} type="button">
            {t("newExercise")}
          </Button>
        }
        description={t("emptyText")}
        title={t("emptyTitle")}
      />
    );
  }
  const params = search.params;
  const showArchived = readFlag(params, GYM_PARAMS.archived);
  const shown = filterExercises(all, {
    text: readSearch(params),
    muscleGroupId: readId(params, GYM_PARAMS.group),
    showArchived,
  });

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label className="text-muted-foreground text-xs" htmlFor={searchId}>
          {t("search")}
        </Label>
        <Input
          id={searchId}
          onChange={(event) => search.replace(event.target.value)}
          placeholder={t("searchPlaceholder")}
          size="lg"
          type="search"
          value={readSearch(params)}
        />
      </div>
      <MuscleFilter
        groups={groups.data?.muscleGroups ?? []}
        archived={{
          shown: showArchived,
          onToggle: () => (showArchived ? archived.close() : archived.replace("")),
        }}
        onGroup={(id) => (id === null ? group.close() : group.replace(id))}
        selected={readId(params, GYM_PARAMS.group)}
      />
      {shown.length === 0 ? (
        <EmptyRegion description={t("noMatchText")} title={t("noMatchTitle")} />
      ) : (
        <ExerciseRows exercises={shown} onOpen={(id) => detail.open(id)} />
      )}
    </>
  );
}
