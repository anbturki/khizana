"use client";

import { Button } from "@anbase/components";
import { MEASUREMENT_UNITS, type MeasurementUnit, type SectionKind } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { UNIT } from "@/features/gym/closed-sets";
import { Segmented } from "./segmented";
import type { AddToDay } from "./use-add-to-day";

export interface PickerCreateProps {
  readonly name: string;
  /** The muscle group the list is filtered by, given to the new exercise. */
  readonly muscleGroup: string | undefined;
  readonly section: SectionKind;
  readonly add: AddToDay;
  readonly onCreated: () => void;
}

/** The searched name is not in the library yet: create it on the spot and add it to the day. */
export function PickerCreate({ name, muscleGroup, section, add, onCreated }: PickerCreateProps) {
  const t = useTranslations("gym");
  const [unit, setUnit] = useState<MeasurementUnit>(UNIT.reps);
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl bg-card p-3.5">
      <p className="font-semibold text-sm">{t("picker.createTitle", { name })}</p>
      <Segmented
        label={t("form.unit")}
        onChange={setUnit}
        options={MEASUREMENT_UNITS.map((value) => ({ value, label: t(`form.units.${value}`) }))}
        value={unit}
      />
      <Button
        disabled={add.pending}
        onClick={() =>
          void add
            .createAndAdd({
              name,
              unit,
              muscleGroups: muscleGroup === undefined ? [] : [muscleGroup],
            })
            .then(onCreated, () => undefined)
        }
        size="lg"
        type="button"
      >
        {t("picker.createAndAdd", { section: t(`sections.${section}`) })}
      </Button>
    </div>
  );
}
