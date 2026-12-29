import { Button } from "@anbase/components";
import { useTranslations } from "next-intl";
import type { ExerciseSummary } from "@/features/gym/api";

export interface PickerRowsProps {
  readonly exercises: readonly ExerciseSummary[];
  readonly disabled: boolean;
  readonly onAdd: (exercise: ExerciseSummary) => void;
}

export function PickerRows({ exercises, disabled, onAdd }: PickerRowsProps) {
  const t = useTranslations("gym.picker");
  return (
    <ul className="flex flex-col gap-2">
      {exercises.map((exercise) => (
        <li
          className="flex items-center gap-3 rounded-2xl bg-card py-2.5 ps-3.5 pe-2.5"
          key={exercise.id}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-semibold text-sm">{exercise.name}</span>
            <span className="text-muted-foreground text-xs">
              {exercise.muscleGroups.map((group) => group.name).join(", ")}
            </span>
          </span>
          <Button
            aria-label={t("add", { name: exercise.name })}
            disabled={disabled}
            onClick={() => onAdd(exercise)}
            size="lg"
            type="button"
          >
            {t("addShort")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
