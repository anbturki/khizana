"use client";

import {
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetRoot,
  SheetTitle,
} from "@anbase/components";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { ExerciseDetail } from "@/features/gym/api";
import { useExercise } from "@/features/gym/hooks";
import { Chip, ChipRow } from "./chips";
import { ExerciseActions } from "./exercise-actions";
import { ExerciseHistory } from "./exercise-history";
import { ExerciseResources } from "./exercise-resources";
import { Eyebrow } from "./screen";
import { GYM_TONE } from "./tone";

export interface ExerciseSheetProps {
  readonly exerciseId: string;
  readonly onClose: () => void;
  readonly onEdit: () => void;
}

// The vendored sheet keeps its border; on a phone it takes the full width.
const CONTENT_CLASS = "w-full gap-0 bg-card p-0 shadow-(--shadow-float) sm:max-w-md";

export function ExerciseSheet({ exerciseId, onClose, onEdit }: ExerciseSheetProps) {
  const t = useTranslations("gym.exercise");
  const exercise = useExercise(exerciseId);
  return (
    <SheetRoot onOpenChange={(open) => open || onClose()} open>
      <SheetContent aria-describedby={undefined} className={CONTENT_CLASS} side="right">
        {exercise.isPending ? <LoadingRegion label={t("loading")} /> : null}
        {exercise.isError ? (
          <>
            <SheetTitle className="sr-only">{t("title")}</SheetTitle>
            <ErrorRegion error={exercise.error} onRetry={() => exercise.refetch()} />
          </>
        ) : null}
        {exercise.data === undefined ? null : (
          <ExerciseBody exercise={exercise.data.exercise} onClose={onClose} onEdit={onEdit} />
        )}
      </SheetContent>
    </SheetRoot>
  );
}

interface ExerciseBodyProps {
  readonly exercise: ExerciseDetail;
  readonly onClose: () => void;
  readonly onEdit: () => void;
}

function ExerciseBody({ exercise, onClose, onEdit }: ExerciseBodyProps) {
  const t = useTranslations("gym.exercise");
  const [first] = exercise.muscleGroups;
  const tags = [
    ...exercise.muscleGroups.map((group) => ({ key: `group-${group.id}`, name: group.name })),
    ...exercise.machines.map((machine) => ({ key: `machine-${machine.id}`, name: machine.name })),
  ];
  return (
    <>
      <SheetHeader className="gap-2.5 px-5 pt-6 pr-12">
        <Eyebrow>
          {first === undefined ? t("library") : t("libraryIn", { group: first.name })}
        </Eyebrow>
        <SheetTitle className="font-bold text-2xl leading-tight">{exercise.name}</SheetTitle>
        <SheetDescription className="sr-only">{t("description")}</SheetDescription>
        <ChipRow>
          {tags.map((tag, index) => (
            <Chip key={tag.key} tone={index === 0 ? GYM_TONE.soft : undefined}>
              {tag.name}
            </Chip>
          ))}
          {exercise.equipment === "" ? null : <Chip>{exercise.equipment}</Chip>}
        </ChipRow>
        {exercise.archived ? (
          <p className="text-muted-foreground text-sm">{t("archivedNote")}</p>
        ) : null}
      </SheetHeader>
      <SheetBody className="mx-0 gap-6 px-5 pb-6">
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">{t("howTo")}</h3>
          <p className="whitespace-pre-line text-[15px] leading-relaxed">
            {exercise.howTo === "" ? t("noHowTo") : exercise.howTo}
          </p>
        </section>
        <ExerciseResources exercise={exercise} />
        <ExerciseHistory exerciseId={exercise.id} />
        <ExerciseActions exercise={exercise} onDeleted={onClose} onEdit={onEdit} />
      </SheetBody>
    </>
  );
}
