import { z } from "zod";

export const SECTION_KINDS = ["warmup", "main", "cooldown"] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

export const MEASUREMENT_UNITS = ["reps", "time"] as const;
export type MeasurementUnit = (typeof MEASUREMENT_UNITS)[number];

/** Sunday first, matching `Date.prototype.getUTCDay`. */
export const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const COLLECTIONS = {
  muscleGroups: "muscle_groups",
  machines: "machines",
  exercises: "exercises",
  plans: "plans",
  sessions: "sessions",
  setLogs: "set_logs",
} as const;

export const GYM_EVENTS = {
  sessionCompleted: "gym.session.completed",
  planActivated: "gym.plan.activated",
} as const;

export const WORKOUT_REMINDER = "workout";

export const GYM_KINDS = { plan: "plan", session: "session", set: "set" } as const;

export const GYM_LIMITS = {
  nameMax: 120,
  textMax: 2000,
  urlMax: 2000,
  resourcesPerExercise: 20,
  tagsPerExercise: 20,
  itemsPerDay: 24,
  setsPerLog: 20,
  repsMax: 1000,
  secondsMax: 86_400,
  weightMax: 2000,
  targetSetsMax: 50,
  historySessionsDefault: 10,
  historySessionsMax: 100,
  importMaxItems: 1000,
} as const;

export const ID_LENGTH = 16;

export const idSchema = z.string().regex(/^[a-f0-9]{16}$/);
export const dateSchema = z.iso.date();
export const setIdSchema = z.string().regex(/^[a-z0-9]{1,32}$/);
const nameSchema = z.string().trim().min(1).max(GYM_LIMITS.nameMax);
const textSchema = z.string().max(GYM_LIMITS.textMax);
export const repsSchema = z.number().int().min(1).max(GYM_LIMITS.repsMax);
export const secondsSchema = z.number().int().min(1).max(GYM_LIMITS.secondsMax);
export const weightSchema = z.number().min(0).max(GYM_LIMITS.weightMax);

export const muscleGroupSchema = z.object({ id: idSchema, name: nameSchema });
export type MuscleGroup = z.infer<typeof muscleGroupSchema>;

export const machineSchema = z.object({ id: idSchema, name: nameSchema, notes: textSchema });
export type Machine = z.infer<typeof machineSchema>;

export const resourceSchema = z.object({
  id: idSchema,
  title: nameSchema,
  url: z.url({ protocol: /^https?$/ }).max(GYM_LIMITS.urlMax),
});
export type Resource = z.infer<typeof resourceSchema>;

export const exerciseSchema = z.object({
  id: idSchema,
  name: nameSchema,
  unit: z.enum(MEASUREMENT_UNITS),
  muscleGroupIds: z.array(idSchema).max(GYM_LIMITS.tagsPerExercise),
  machineIds: z.array(idSchema).max(GYM_LIMITS.tagsPerExercise),
  equipment: textSchema,
  howTo: textSchema,
  resources: z.array(resourceSchema).max(GYM_LIMITS.resourcesPerExercise),
  archived: z.boolean(),
  /** Workspace-wide, because each member's set logs are visible only to that member. */
  logged: z.boolean().default(false),
});
export type Exercise = z.infer<typeof exerciseSchema>;

export const targetSchema = z.object({
  sets: z.number().int().min(1).max(GYM_LIMITS.targetSetsMax),
  reps: repsSchema.nullable(),
  seconds: secondsSchema.nullable(),
  weight: weightSchema.nullable(),
});
export type Target = z.infer<typeof targetSchema>;

export const itemSchema = z.object({
  id: idSchema,
  section: z.enum(SECTION_KINDS),
  exerciseId: idSchema,
  order: z.number().int().min(0).max(999),
  target: targetSchema,
});
export type Item = z.infer<typeof itemSchema>;

export const daySchema = z.object({
  weekday: z.enum(WEEKDAYS),
  label: z.string().trim().max(GYM_LIMITS.nameMax),
  rest: z.boolean(),
  items: z.array(itemSchema).max(GYM_LIMITS.itemsPerDay),
});
export type Day = z.infer<typeof daySchema>;

export const planSchema = z.object({
  id: idSchema,
  name: nameSchema,
  active: z.boolean(),
  days: z.array(daySchema).max(WEEKDAYS.length),
});
export type Plan = z.infer<typeof planSchema>;

/** A copy of the plan item taken when the session started, so later plan edits never rewrite it. */
export const sessionEntrySchema = z.object({
  itemId: idSchema,
  section: z.enum(SECTION_KINDS),
  exerciseId: idSchema,
  exerciseName: nameSchema,
  unit: z.enum(MEASUREMENT_UNITS),
  order: z.number().int().min(0),
  target: targetSchema.nullable(),
  loggedSets: z.number().int().min(0),
  completed: z.boolean(),
});
export type SessionEntry = z.infer<typeof sessionEntrySchema>;

export const sessionSchema = z.object({
  date: dateSchema,
  weekday: z.enum(WEEKDAYS),
  planId: idSchema.nullable(),
  planName: z.string().nullable(),
  dayLabel: z.string(),
  entries: z.array(sessionEntrySchema),
  notes: textSchema,
  completed: z.boolean(),
  completedAt: z.string().nullable(),
});
export type Session = z.infer<typeof sessionSchema>;

export const setLogSchema = z.object({
  id: setIdSchema,
  date: dateSchema,
  exerciseId: idSchema,
  exerciseName: nameSchema,
  itemId: idSchema,
  reps: repsSchema.nullable(),
  seconds: secondsSchema.nullable(),
  weight: weightSchema.nullable(),
  loggedAt: z.string(),
});
export type SetLog = z.infer<typeof setLogSchema>;

export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function sameName(a: string, b: string): boolean {
  return nameKey(a) === nameKey(b);
}

export function weekdayOf(date: string): Weekday {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? WEEKDAYS[0];
}

/**
 * Exercise ids are a fixed length of lowercase hex, so every key that starts with one sorts as one
 * contiguous run whatever the database collation does with the `:` separators.
 */
export function setLogKey(exerciseId: string, date: string, setId: string): string {
  return `${exerciseId}:${date}:${setId}`;
}

export function exerciseSetsPrefix(exerciseId: string): string {
  return `${exerciseId}:`;
}

export function daySetsPrefix(exerciseId: string, date: string): string {
  return `${exerciseId}:${date}:`;
}
