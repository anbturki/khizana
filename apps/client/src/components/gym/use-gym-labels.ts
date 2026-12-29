import type { MeasurementUnit, Target } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { UNIT } from "@/features/gym/closed-sets";
import type { LoggedSet, SetGroup } from "@/features/gym/set-groups";

interface Scheme {
  readonly sets: number;
  readonly reps: number | null;
  readonly seconds: number | null;
  readonly weight: number | null;
}

interface DayLike {
  readonly label: string;
  readonly rest: boolean;
}

/** Words for targets, logged sets and plan days: "3 x 10 at 22 kg", "8 x 40 kg", "Rest". */
export function useGymLabels() {
  const t = useTranslations("gym");

  function scheme({ sets, reps, seconds, weight }: Scheme): string {
    const base =
      seconds === null
        ? t("measure.reps", { sets, reps: reps ?? 0 })
        : t("measure.time", { sets, seconds });
    if (weight === null) return base;
    return t("measure.withWeight", { base, weight });
  }

  function set({ reps, seconds, weight }: LoggedSet): string {
    if (seconds !== null) {
      if (weight === null) return t("measure.setTime", { seconds });
      return t("measure.setTimeWeight", { seconds, weight });
    }
    if (weight === null) return t("measure.setReps", { reps: reps ?? 0 });
    return t("measure.setRepsWeight", { reps: reps ?? 0, weight });
  }

  function dayTitle(day: DayLike | null): string {
    if (day === null) return t("week.notPlanned");
    if (day.label !== "") return day.label;
    return t(day.rest ? "week.rest" : "week.untitled");
  }

  return {
    target: (value: Target) => scheme(value),
    group: (value: SetGroup) => scheme({ ...value, sets: value.count }),
    set,
    dayTitle,
    amountLabel: (unit: MeasurementUnit) =>
      t(unit === UNIT.reps ? "measure.repsField" : "measure.secondsField"),
  };
}
