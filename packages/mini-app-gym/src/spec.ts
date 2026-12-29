import { defineOperationSpec } from "@khizana/host-sdk";
import { z } from "zod";
import {
  dateSchema,
  exerciseSchema,
  GYM_LIMITS,
  idSchema,
  MEASUREMENT_UNITS,
  machineSchema,
  muscleGroupSchema,
  repsSchema,
  SECTION_KINDS,
  secondsSchema,
  sessionEntrySchema,
  setIdSchema,
  setLogSchema,
  targetSchema,
  WEEKDAYS,
  weightSchema,
} from "./model";

const confirm = z.literal(true);
const name = z.string().trim().min(1).max(GYM_LIMITS.nameMax);
const text = z.string().max(GYM_LIMITS.textMax);
const localDate = dateSchema
  .optional()
  .describe("The member's local date. Defaults to the server's UTC date; at most one day away.");

/** GET carries input in the query string, where a flag arrives as text. */
const queryFlag = z.union([z.boolean(), z.stringbool()]);

const namedRef = z.object({ id: idSchema, name: z.string() });
const exerciseSummary = z.object({
  id: idSchema,
  name: z.string(),
  unit: z.enum(MEASUREMENT_UNITS),
  archived: z.boolean(),
  muscleGroups: z.array(namedRef),
  machines: z.array(namedRef),
});
const exerciseDetail = exerciseSchema.extend({
  muscleGroups: z.array(namedRef),
  machines: z.array(namedRef),
  hasHistory: z.boolean(),
});

export const listExercisesSpec = defineOperationSpec({
  id: "list_exercises",
  title: "List exercises",
  description:
    "Lists exercises in the library, filtered by muscle group, machine or text. Archived exercises are left out unless asked for.",
  access: "read",
  destructive: false,
  input: z.object({
    muscleGroupId: idSchema.optional(),
    machineId: idSchema.optional(),
    text: z.string().max(GYM_LIMITS.nameMax).optional(),
    includeArchived: queryFlag.default(false),
  }),
  output: z.object({ exercises: z.array(exerciseSummary) }),
  http: { method: "GET", path: "/exercises" },
});

export const getExerciseSpec = defineOperationSpec({
  id: "get_exercise",
  title: "Get an exercise",
  description:
    "Returns one exercise with its muscle groups, machines, how-to notes and resource links.",
  access: "read",
  destructive: false,
  input: z.object({ exerciseId: idSchema }),
  output: z.object({ exercise: exerciseDetail }),
  http: { method: "GET", path: "/exercises/:exerciseId" },
});

export const saveExerciseSpec = defineOperationSpec({
  id: "save_exercise",
  title: "Save an exercise",
  description:
    "Creates an exercise, or updates it when exerciseId is given. Muscle groups and machines are given by name; missing ones are created. Resource links are kept.",
  access: "write",
  destructive: false,
  input: z.object({
    exerciseId: idSchema.optional(),
    name,
    unit: z.enum(MEASUREMENT_UNITS),
    muscleGroups: z.array(name).max(GYM_LIMITS.tagsPerExercise).default([]),
    machines: z.array(name).max(GYM_LIMITS.tagsPerExercise).default([]),
    equipment: text.default(""),
    howTo: text.default(""),
  }),
  output: z.object({ exercise: exerciseDetail }),
  http: { method: "POST", path: "/exercises" },
});

export const listMuscleGroupsSpec = defineOperationSpec({
  id: "list_muscle_groups",
  title: "List muscle groups",
  description: "Lists the muscle groups in the library.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ muscleGroups: z.array(muscleGroupSchema) }),
  http: { method: "GET", path: "/muscle_groups" },
});

export const saveMuscleGroupSpec = defineOperationSpec({
  id: "save_muscle_group",
  title: "Save a muscle group",
  description:
    "Creates a muscle group, or renames it when muscleGroupId is given. Creating a name that exists returns the existing one.",
  access: "write",
  destructive: false,
  input: z.object({ muscleGroupId: idSchema.optional(), name }),
  output: z.object({ muscleGroup: muscleGroupSchema }),
  http: { method: "POST", path: "/muscle_groups" },
});

export const deleteMuscleGroupSpec = defineOperationSpec({
  id: "delete_muscle_group",
  title: "Delete a muscle group",
  description:
    "Deletes a muscle group that no exercise uses. One that is still on an exercise is refused; remove it from those exercises first.",
  access: "write",
  destructive: true,
  input: z.object({ muscleGroupId: idSchema, confirm }),
  output: z.object({ deleted: z.boolean() }),
  http: { method: "DELETE", path: "/muscle_groups/:muscleGroupId" },
});

export const listMachinesSpec = defineOperationSpec({
  id: "list_machines",
  title: "List machines",
  description: "Lists the machines in the library.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ machines: z.array(machineSchema) }),
  http: { method: "GET", path: "/machines" },
});

export const saveMachineSpec = defineOperationSpec({
  id: "save_machine",
  title: "Save a machine",
  description:
    "Creates a machine, or updates it when machineId is given. Creating a name that exists returns the existing one.",
  access: "write",
  destructive: false,
  input: z.object({ machineId: idSchema.optional(), name, notes: text.default("") }),
  output: z.object({ machine: machineSchema }),
  http: { method: "POST", path: "/machines" },
});

export const deleteMachineSpec = defineOperationSpec({
  id: "delete_machine",
  title: "Delete a machine",
  description:
    "Deletes a machine that no exercise uses. One that is still on an exercise is refused; remove it from those exercises first.",
  access: "write",
  destructive: true,
  input: z.object({ machineId: idSchema, confirm }),
  output: z.object({ deleted: z.boolean() }),
  http: { method: "DELETE", path: "/machines/:machineId" },
});

export const addResourceSpec = defineOperationSpec({
  id: "add_resource",
  title: "Add a resource link",
  description: "Adds a link (a video or an article) on how to do an exercise. Links only.",
  access: "write",
  destructive: false,
  input: z.object({
    exerciseId: idSchema,
    title: name,
    url: z.url({ protocol: /^https?$/ }).max(GYM_LIMITS.urlMax),
  }),
  output: z.object({ exercise: exerciseDetail }),
  http: { method: "POST", path: "/resources" },
});

export const removeResourceSpec = defineOperationSpec({
  id: "remove_resource",
  title: "Remove a resource link",
  description: "Removes one resource link from an exercise.",
  access: "write",
  destructive: false,
  input: z.object({ exerciseId: idSchema, resourceId: idSchema }),
  output: z.object({ exercise: exerciseDetail }),
  http: { method: "DELETE", path: "/resources/:resourceId" },
});

export const archiveExerciseSpec = defineOperationSpec({
  id: "archive_exercise",
  title: "Archive an exercise",
  description:
    "Hides an exercise from pickers and lists while keeping its history. Pass archived false to bring it back.",
  access: "write",
  destructive: false,
  input: z.object({ exerciseId: idSchema, archived: z.boolean().default(true) }),
  output: z.object({ exercise: exerciseDetail }),
  http: { method: "POST", path: "/archived_exercises" },
});

export const deleteExerciseSpec = defineOperationSpec({
  id: "delete_exercise",
  title: "Delete an exercise",
  description:
    "Deletes an exercise that has no logged sets and is in no plan. An exercise with history is refused; archive it instead.",
  access: "write",
  destructive: true,
  input: z.object({ exerciseId: idSchema, confirm }),
  output: z.object({ deleted: z.boolean() }),
  http: { method: "DELETE", path: "/exercises/:exerciseId" },
});

const planItemView = z.object({
  id: idSchema,
  section: z.enum(SECTION_KINDS),
  exerciseId: idSchema,
  exerciseName: z.string(),
  order: z.number().int(),
  target: targetSchema,
});
const planDayView = z.object({
  weekday: z.enum(WEEKDAYS),
  label: z.string(),
  rest: z.boolean(),
  sections: z.array(z.object({ section: z.enum(SECTION_KINDS), items: z.array(planItemView) })),
});
const planView = z.object({
  id: idSchema,
  name: z.string(),
  active: z.boolean(),
  days: z.array(planDayView),
});

export const listPlansSpec = defineOperationSpec({
  id: "list_plans",
  title: "List plans",
  description: "Lists the training plans and which one is active.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({
    plans: z.array(
      z.object({
        id: idSchema,
        name: z.string(),
        active: z.boolean(),
        trainingDays: z.number().int(),
      }),
    ),
  }),
  http: { method: "GET", path: "/plans" },
});

export const getPlanSpec = defineOperationSpec({
  id: "get_plan",
  title: "Get a plan",
  description: "Returns one plan's repeating week: each day with its sections and items.",
  access: "read",
  destructive: false,
  input: z.object({ planId: idSchema }),
  output: z.object({ plan: planView }),
  http: { method: "GET", path: "/plans/:planId" },
});

export const savePlanSpec = defineOperationSpec({
  id: "save_plan",
  title: "Save a plan",
  description: "Creates a plan, or renames it when planId is given. A new plan is not active.",
  access: "write",
  destructive: false,
  input: z.object({ planId: idSchema.optional(), name }),
  output: z.object({ plan: planView }),
  http: { method: "POST", path: "/plans" },
});

export const saveDaySpec = defineOperationSpec({
  id: "save_day",
  title: "Save a day",
  description:
    "Adds or changes one weekday of a plan's repeating week: its label and whether it is a rest day. Items are kept.",
  access: "write",
  destructive: false,
  input: z.object({
    planId: idSchema,
    weekday: z.enum(WEEKDAYS),
    label: z.string().trim().max(GYM_LIMITS.nameMax).default(""),
    rest: z.boolean().default(false),
  }),
  output: z.object({ plan: planView }),
  http: { method: "POST", path: "/days" },
});

export const removeDaySpec = defineOperationSpec({
  id: "remove_day",
  title: "Remove a day",
  description:
    "Removes one weekday and all its items from a plan. Logged sessions keep their copy of the items.",
  access: "write",
  destructive: true,
  input: z.object({ planId: idSchema, weekday: z.enum(WEEKDAYS), confirm }),
  output: z.object({ plan: planView }),
  http: { method: "POST", path: "/removed_days" },
});

export const saveItemSpec = defineOperationSpec({
  id: "save_item",
  title: "Save an item",
  description:
    "Adds an exercise to a section of a plan day, or changes the item when itemId is given. Reps exercises take reps; time exercises take seconds. The day must exist.",
  access: "write",
  destructive: false,
  input: z.object({
    planId: idSchema,
    weekday: z.enum(WEEKDAYS),
    itemId: idSchema.optional(),
    section: z.enum(SECTION_KINDS),
    exerciseId: idSchema,
    order: z.number().int().min(0).max(999).optional(),
    sets: z.number().int().min(1).max(GYM_LIMITS.targetSetsMax),
    reps: repsSchema.optional(),
    seconds: secondsSchema.optional(),
    weight: weightSchema.optional(),
  }),
  output: z.object({ plan: planView }),
  http: { method: "POST", path: "/items" },
});

export const removeItemSpec = defineOperationSpec({
  id: "remove_item",
  title: "Remove an item",
  description: "Removes one item from a plan day. Logged sessions keep their copy.",
  access: "write",
  destructive: false,
  input: z.object({ planId: idSchema, itemId: idSchema }),
  output: z.object({ plan: planView }),
  http: { method: "DELETE", path: "/items/:itemId" },
});

export const setActivePlanSpec = defineOperationSpec({
  id: "set_active_plan",
  title: "Set the active plan",
  description: "Makes one plan the active one; every other plan stops being active.",
  access: "write",
  destructive: false,
  input: z.object({ planId: idSchema }),
  output: z.object({ plan: planView }),
  http: { method: "POST", path: "/active_plan" },
});

export const deletePlanSpec = defineOperationSpec({
  id: "delete_plan",
  title: "Delete a plan",
  description: "Deletes a plan. Logged sessions keep their copy of its items.",
  access: "write",
  destructive: true,
  input: z.object({ planId: idSchema, confirm }),
  output: z.object({ deleted: z.boolean() }),
  http: { method: "DELETE", path: "/plans/:planId" },
});

const todayEntry = sessionEntrySchema.extend({ done: z.boolean() });
const progress = z.object({ done: z.number().int(), total: z.number().int() });

export const getTodaySpec = defineOperationSpec({
  id: "get_today",
  title: "Get today's workout",
  description:
    "Returns the workout for the date's weekday from the active plan, grouped by section with per-section and overall progress. Once a set is logged, it shows that session's copy.",
  access: "read",
  destructive: false,
  input: z.object({ date: localDate }),
  output: z.object({
    date: dateSchema,
    weekday: z.enum(WEEKDAYS),
    plan: namedRef.nullable(),
    dayLabel: z.string(),
    rest: z.boolean(),
    sections: z.array(
      z.object({ section: z.enum(SECTION_KINDS), entries: z.array(todayEntry), progress }),
    ),
    progress,
    started: z.boolean(),
    completed: z.boolean(),
  }),
  http: { method: "GET", path: "/today" },
  telegram: { command: "gym_today", description: "show today's workout" },
});

export const logSetSpec = defineOperationSpec({
  id: "log_set",
  title: "Log a set",
  description:
    "Logs one or more identical sets of an exercise for the date's session, starting the session on the first set. Pass setId to correct a set already logged that day.",
  access: "write",
  destructive: false,
  input: z.object({
    date: localDate,
    exerciseId: idSchema.optional(),
    exercise: name
      .optional()
      .describe(
        "The exercise by name, in place of exerciseId: an exact name or the start of exactly one name.",
      ),
    itemId: idSchema.optional(),
    setId: setIdSchema.optional(),
    reps: repsSchema.optional(),
    seconds: secondsSchema.optional(),
    weight: weightSchema.optional(),
    count: z.number().int().min(1).max(GYM_LIMITS.setsPerLog).default(1),
  }),
  output: z.object({ sets: z.array(setLogSchema), entry: sessionEntrySchema }),
  http: { method: "POST", path: "/sets" },
  telegram: {
    command: "gym_log",
    description:
      "log sets: /gym_log <exercise> <weight> <reps> [sets], or <seconds>s [sets] for timed",
  },
});

export const removeSetSpec = defineOperationSpec({
  id: "remove_set",
  title: "Remove a logged set",
  description:
    "Removes one logged set of the date's session: the set named by setId with its exercise, else the latest set logged that day, optionally the latest of one exercise. The session's set count follows; there is no fixed number of sets.",
  access: "write",
  destructive: false,
  input: z.object({
    date: localDate,
    exerciseId: idSchema.optional(),
    exercise: name.optional().describe("The exercise by name, in place of exerciseId."),
    setId: setIdSchema.optional(),
  }),
  output: z.object({ set: setLogSchema, entry: sessionEntrySchema }),
  http: { method: "POST", path: "/removed_sets" },
  telegram: {
    command: "gym_undo",
    description: "remove the last logged set: /gym_undo [exercise]",
  },
});

export const completeItemSpec = defineOperationSpec({
  id: "complete_item",
  title: "Tick an item",
  description: "Marks one item of the date's session done, or not done with completed false.",
  access: "write",
  destructive: false,
  input: z.object({ date: localDate, itemId: idSchema, completed: z.boolean().default(true) }),
  output: z.object({ entry: sessionEntrySchema }),
  http: { method: "POST", path: "/completed_items" },
});

export const finishSessionSpec = defineOperationSpec({
  id: "finish_session",
  title: "Finish the workout",
  description: "Marks the date's session complete and clears that day's workout reminder.",
  access: "write",
  destructive: false,
  input: z.object({ date: localDate, notes: text.optional() }),
  output: z.object({ date: dateSchema, completed: z.boolean(), progress }),
  http: { method: "POST", path: "/finished_sessions" },
  telegram: { command: "gym_done", description: "finish today's workout" },
});

const historySet = setLogSchema.pick({ id: true, reps: true, seconds: true, weight: true });
const historyEntry = z.object({
  exerciseId: idSchema,
  exerciseName: z.string(),
  section: z.enum(SECTION_KINDS).nullable(),
  sets: z.array(historySet),
});

export const getHistorySpec = defineOperationSpec({
  id: "get_history",
  title: "Get history",
  description:
    "Returns past sessions newest first: the last sessions of one exercise, or every session between two dates.",
  access: "read",
  destructive: false,
  input: z.object({
    exerciseId: idSchema.optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(GYM_LIMITS.historySessionsMax)
      .default(GYM_LIMITS.historySessionsDefault),
  }),
  output: z.object({
    sessions: z.array(
      z.object({
        date: dateSchema,
        dayLabel: z.string(),
        completed: z.boolean(),
        entries: z.array(historyEntry),
      }),
    ),
  }),
  http: { method: "GET", path: "/history" },
});

export const deleteSessionSpec = defineOperationSpec({
  id: "delete_session",
  title: "Delete a session",
  description: "Deletes the signed-in member's session for one date and the sets logged in it.",
  access: "write",
  destructive: true,
  input: z.object({ date: dateSchema, confirm }),
  output: z.object({ deleted: z.boolean(), setsDeleted: z.number().int() }),
  http: { method: "DELETE", path: "/sessions/:date" },
});
