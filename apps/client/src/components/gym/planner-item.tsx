"use client";

import { Button, Input, Label } from "@anbase/components";
import type { Weekday } from "@khizana/mini-app-gym";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type HTMLAttributes, useId, useState } from "react";
import type { ExerciseSummary, PlanItem } from "@/features/gym/api";
import { useRemoveItem, useSaveItem } from "@/features/gym/hooks";
import { readTarget, type TargetText, targetText, unitOfTarget } from "@/features/gym/measure";
import { GYM_SURFACE } from "./tone";
import { useGymLabels } from "./use-gym-labels";

export interface PlannerItemProps {
  readonly planId: string;
  readonly weekday: Weekday;
  readonly item: PlanItem;
  readonly exercise: ExerciseSummary | undefined;
  readonly number: number;
}

type Field = keyof TargetText;

const INPUT_MODES = {
  sets: "numeric",
  amount: "numeric",
  weight: "decimal",
} as const satisfies Record<Field, HTMLAttributes<HTMLInputElement>["inputMode"]>;
const FIELDS: readonly Field[] = ["sets", "amount", "weight"];

/** One exercise in a section: its target is edited in place and saved when a field loses focus. */
export function PlannerItem({ planId, weekday, item, exercise, number }: PlannerItemProps) {
  const t = useTranslations("gym.planner");
  const labels = useGymLabels();
  const id = useId();
  const save = useSaveItem();
  const remove = useRemoveItem();
  const unit = unitOfTarget(item.target);
  const [text, setText] = useState<TargetText>(() => targetText(item.target));
  const [invalid, setInvalid] = useState(false);
  const fieldLabel = { sets: t("sets"), amount: labels.amountLabel(unit), weight: t("kg") };
  const groups = exercise?.muscleGroups.map((group) => group.name).join(", ") ?? "";

  function commit() {
    const target = readTarget(unit, text);
    setInvalid(target === null);
    if (target === null) return;
    const unchanged = FIELDS.every((field) => text[field] === targetText(item.target)[field]);
    if (unchanged) return;
    const { section, exerciseId, order } = item;
    save.mutate({ planId, weekday, itemId: item.id, section, exerciseId, order, ...target });
  }

  return (
    <li className={`${GYM_SURFACE.row} flex flex-wrap items-center gap-2.5 px-3 py-2`}>
      <span className="w-7 shrink-0 text-center font-bold text-lg text-muted-foreground">
        {number}
      </span>
      <div className="flex min-w-0 flex-[1_1_12rem] flex-col gap-0.5">
        <span className="font-semibold">{item.exerciseName}</span>
        {groups === "" ? null : <span className="text-muted-foreground text-sm">{groups}</span>}
      </div>
      <div className="flex gap-2">
        {FIELDS.map((field) => (
          <div className="flex flex-col gap-1" key={field}>
            <Label className="text-muted-foreground text-xs" htmlFor={`${id}-${field}`}>
              {fieldLabel[field]}
            </Label>
            <Input
              aria-invalid={invalid}
              className="w-18 font-semibold"
              id={`${id}-${field}`}
              inputMode={INPUT_MODES[field]}
              onBlur={commit}
              onChange={(event) => setText({ ...text, [field]: event.target.value })}
              value={text[field]}
            />
          </div>
        ))}
      </div>
      <Button
        aria-label={t("remove", { name: item.exerciseName })}
        disabled={remove.isPending}
        onClick={() => remove.mutate({ planId, itemId: item.id })}
        size="icon-lg"
        type="button"
        variant="ghost"
      >
        <X aria-hidden />
      </Button>
      {invalid ? (
        <p className="w-full text-destructive text-sm" role="alert">
          {t("invalidTarget")}
        </p>
      ) : null}
      {save.isError ? (
        <p className="w-full text-destructive text-sm" role="alert">
          {t("saveFailed")}
        </p>
      ) : null}
    </li>
  );
}
