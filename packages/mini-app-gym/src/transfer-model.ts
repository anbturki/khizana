import { z } from "zod";
import {
  GYM_LIMITS,
  MEASUREMENT_UNITS,
  repsSchema,
  resourceSchema,
  SECTION_KINDS,
  secondsSchema,
  WEEKDAYS,
  weightSchema,
} from "./model";

const name = z.string().trim().min(1).max(GYM_LIMITS.nameMax);
const text = z.string().max(GYM_LIMITS.textMax);

export const machineTransferSchema = z.strictObject({
  name,
  notes: text.default(""),
});
export type MachineTransfer = z.output<typeof machineTransferSchema>;

export const exerciseTransferSchema = z.strictObject({
  name,
  unit: z.enum(MEASUREMENT_UNITS),
  muscleGroups: z.array(name).max(GYM_LIMITS.tagsPerExercise).default([]),
  machines: z.array(name).max(GYM_LIMITS.tagsPerExercise).default([]),
  equipment: text.default(""),
  howTo: text.default(""),
  resources: z
    .array(z.strictObject({ title: name, url: resourceSchema.shape.url }))
    .max(GYM_LIMITS.resourcesPerExercise)
    .default([]),
  archived: z.boolean().default(false),
});
export type ExerciseTransfer = z.output<typeof exerciseTransferSchema>;

export const planItemTransferSchema = z.strictObject({
  section: z.enum(SECTION_KINDS),
  exercise: name,
  sets: z.number().int().min(1).max(GYM_LIMITS.targetSetsMax),
  reps: repsSchema.nullable().default(null),
  seconds: secondsSchema.nullable().default(null),
  weight: weightSchema.nullable().default(null),
});
export type PlanItemTransfer = z.output<typeof planItemTransferSchema>;

export const planDayTransferSchema = z.strictObject({
  weekday: z.enum(WEEKDAYS),
  label: z.string().trim().max(GYM_LIMITS.nameMax).default(""),
  rest: z.boolean().default(false),
  items: z.array(planItemTransferSchema).max(GYM_LIMITS.itemsPerDay).default([]),
});
export type PlanDayTransfer = z.output<typeof planDayTransferSchema>;

export const planTransferSchema = z.strictObject({
  name,
  days: z.array(planDayTransferSchema).max(WEEKDAYS.length).default([]),
});
export type PlanTransfer = z.output<typeof planTransferSchema>;
