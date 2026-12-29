"use client";

import { Button, DialogTitle, Input, Label, Textarea } from "@anbase/components";
import { cn } from "@anbase/ui";
import { GYM_LIMITS, MEASUREMENT_UNITS } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { useId } from "react";
import type { ExerciseDetail } from "@/features/gym/api";
import type { ExerciseDraft } from "@/features/gym/exercise-draft";
import { useMachines, useMuscleGroups } from "@/features/gym/hooks";
import { DraftLinks } from "./draft-links";
import { ExerciseResources } from "./exercise-resources";
import { Segmented } from "./segmented";
import { TagPicker } from "./tag-picker";
import { GYM_TONE } from "./tone";
import { useExerciseForm } from "./use-exercise-form";

export interface ExerciseFormProps {
  readonly draft: ExerciseDraft;
  readonly exercise: ExerciseDetail | null;
  readonly onSaved: (exerciseId: string) => void;
}

export function ExerciseForm({ draft, exercise, onSaved }: ExerciseFormProps) {
  const t = useTranslations("gym.form");
  const id = useId();
  const groups = useMuscleGroups().data?.muscleGroups ?? [];
  const machines = useMachines().data?.machines ?? [];
  const form = useExerciseForm(draft, exercise?.id ?? null, onSaved);
  const { value, set } = form;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <DialogTitle className="font-bold text-2xl">
        {t(exercise === null ? "newTitle" : "editTitle")}
      </DialogTitle>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>{t("name")}</Label>
        <Input
          id={`${id}-name`}
          maxLength={GYM_LIMITS.nameMax}
          onChange={(e) => set({ name: e.target.value })}
          placeholder={t("namePlaceholder")}
          required
          size="lg"
          value={value.name}
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-medium text-sm">{t("unit")}</span>
        <Segmented
          label={t("unit")}
          onChange={(unit) => set({ unit })}
          options={MEASUREMENT_UNITS.map((unit) => ({ value: unit, label: t(`units.${unit}`) }))}
          value={value.unit}
        />
      </div>
      <TagPicker
        createLabel={t("newGroup")}
        hint={t("groupsHint")}
        label={t("groups")}
        library={groups.map((g) => g.name)}
        onChange={(muscleGroups) => set({ muscleGroups })}
        placeholder={t("newGroupPlaceholder")}
        selected={value.muscleGroups}
      />
      <TagPicker
        createLabel={t("newMachine")}
        label={t("machines")}
        library={machines.map((m) => m.name)}
        onChange={(names) => set({ machines: names })}
        placeholder={t("newMachinePlaceholder")}
        selected={value.machines}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-equipment`}>{t("equipment")}</Label>
        <Input
          id={`${id}-equipment`}
          maxLength={GYM_LIMITS.textMax}
          onChange={(e) => set({ equipment: e.target.value })}
          placeholder={t("optional")}
          size="lg"
          value={value.equipment}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-how`}>{t("howTo")}</Label>
        <Textarea
          id={`${id}-how`}
          maxLength={GYM_LIMITS.textMax}
          onChange={(e) => set({ howTo: e.target.value })}
          placeholder={t("howToPlaceholder")}
          rows={4}
          value={value.howTo}
        />
      </div>
      {exercise === null ? (
        <DraftLinks links={value.links} onChange={(links) => set({ links })} />
      ) : (
        <ExerciseResources exercise={exercise} />
      )}
      <p aria-live="polite" className="text-destructive text-sm empty:hidden">
        {form.failed ? t("saveFailed") : null}
      </p>
      <Button
        className={cn("h-13 rounded-2xl text-base", GYM_TONE.strong)}
        disabled={form.pending}
        size="lg"
        type="submit"
      >
        {t("save")}
      </Button>
    </form>
  );
}
