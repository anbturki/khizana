import { WEEKDAYS, type Weekday } from "@khizana/mini-app-gym";
import { WEEKDAY } from "./closed-sets";

// The host does not give apps the workspace week start yet, so the week runs Monday first for
// everyone; the plan itself comes back Sunday first.
const FIRST_DAY_INDEX = WEEKDAYS.indexOf(WEEKDAY.monday);
export const WEEK_ORDER: readonly Weekday[] = [
  ...WEEKDAYS.slice(FIRST_DAY_INDEX),
  ...WEEKDAYS.slice(0, FIRST_DAY_INDEX),
];

export interface WeekSlot<D> {
  readonly weekday: Weekday;
  /** The plan's day for this weekday, null when the plan has not added it. */
  readonly day: D | null;
}

/** Seven slots in display order, one per weekday, holding whichever days the plan has. */
export function weekSlots<D extends { readonly weekday: Weekday }>(
  days: readonly D[],
): WeekSlot<D>[] {
  return WEEK_ORDER.map((weekday) => ({
    weekday,
    day: days.find((day) => day.weekday === weekday) ?? null,
  }));
}

export interface Progress {
  readonly done: number;
  readonly total: number;
}

export function percentDone({ done, total }: Progress): number {
  if (total <= 0) return 0;
  return Math.round((Math.min(done, total) / total) * 100);
}
