import { GYM_LIMITS, type MeasurementUnit, type Target } from "@khizana/mini-app-gym";
import { UNIT } from "./closed-sets";

const WHOLE_NUMBER = /^\d+$/;
const DECIMAL_NUMBER = /^\d+([.,]\d+)?$/;

/** A whole number from 1 to `max`, or null for anything else. */
export function parseCount(text: string, max: number): number | null {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER.test(trimmed)) return null;
  const value = Number(trimmed);
  if (value < 1 || value > max) return null;
  return value;
}

/** A weight in kg from 0 to the limit, accepting a decimal comma; null for anything else. */
export function parseWeight(text: string): number | null {
  const trimmed = text.trim();
  if (!DECIMAL_NUMBER.test(trimmed)) return null;
  const value = Number(trimmed.replace(",", "."));
  if (value > GYM_LIMITS.weightMax) return null;
  return value;
}

export interface MeasureText {
  /** Reps for a reps exercise, seconds for a timed one. */
  readonly amount: string;
  /** Empty means no weight. */
  readonly weight: string;
}

export interface Measure {
  readonly reps?: number;
  readonly seconds?: number;
  readonly weight?: number;
}

/** The reps or seconds and the optional weight typed for one set; null when any is invalid. */
export function readMeasure(unit: MeasurementUnit, text: MeasureText): Measure | null {
  const max = unit === UNIT.reps ? GYM_LIMITS.repsMax : GYM_LIMITS.secondsMax;
  const amount = parseCount(text.amount, max);
  if (amount === null) return null;
  const weight = text.weight.trim() === "" ? undefined : parseWeight(text.weight);
  if (weight === null) return null;
  if (unit === UNIT.reps) return { reps: amount, weight };
  return { seconds: amount, weight };
}

export interface TargetText extends MeasureText {
  readonly sets: string;
}

/** A plan item's target from its typed fields; null when any is invalid. */
export function readTarget(
  unit: MeasurementUnit,
  text: TargetText,
): (Measure & { readonly sets: number }) | null {
  const sets = parseCount(text.sets, GYM_LIMITS.targetSetsMax);
  const measure = readMeasure(unit, text);
  if (sets === null || measure === null) return null;
  return { sets, ...measure };
}

/** A target holds reps or seconds, never both, so it names its exercise's unit itself. */
export function unitOfTarget(target: Target): MeasurementUnit {
  return target.seconds === null ? UNIT.reps : UNIT.time;
}

/** The number a target asks for in the exercise's own unit. */
export function targetAmount(target: Target): number | null {
  return target.reps ?? target.seconds;
}

/** What an item starts with when it is added from the library; the member edits it in place. */
export const STARTING_TARGET = { sets: 3, reps: 10, seconds: 30 } as const;

export function startingMeasure(unit: MeasurementUnit): Measure {
  if (unit === UNIT.reps) return { reps: STARTING_TARGET.reps };
  return { seconds: STARTING_TARGET.seconds };
}

/** The fields' starting text for a target, as the inputs show it. */
export function targetText(target: Target): TargetText {
  return {
    sets: String(target.sets),
    amount: String(targetAmount(target) ?? ""),
    weight: target.weight === null ? "" : String(target.weight),
  };
}
