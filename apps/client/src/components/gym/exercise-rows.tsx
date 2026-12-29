import { cn } from "@anbase/ui";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { ExerciseSummary } from "@/features/gym/api";
import { GYM_SURFACE } from "./tone";

export interface ExerciseRowsProps {
  readonly exercises: readonly ExerciseSummary[];
  readonly onOpen: (exerciseId: string) => void;
}

function metaOf(exercise: ExerciseSummary): string {
  const groups = exercise.muscleGroups.map((group) => group.name).join(", ");
  const machines = exercise.machines.map((machine) => machine.name).join(", ");
  return [groups, machines].filter((part) => part !== "").join(" · ");
}

export function ExerciseRows({ exercises, onOpen }: ExerciseRowsProps) {
  const t = useTranslations("gym.library");
  return (
    <ul className="flex flex-col gap-2.5">
      {exercises.map((exercise) => (
        <li key={exercise.id}>
          <button
            className={cn(
              "flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-start",
              GYM_SURFACE.row,
              FOCUS_RING,
            )}
            onClick={() => onOpen(exercise.id)}
            type="button"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-semibold">{exercise.name}</span>
              <span className="text-muted-foreground text-sm">{metaOf(exercise)}</span>
            </span>
            {exercise.archived ? (
              <span className="shrink-0 text-muted-foreground text-xs">{t("archivedTag")}</span>
            ) : null}
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}
