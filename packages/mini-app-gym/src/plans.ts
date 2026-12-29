import { NotFoundError } from "@anbase/errors";
import { bindOperation, type MiniAppRecords } from "@khizana/host-sdk";
import { loadExercise, loadExercises } from "./library";
import {
  COLLECTIONS,
  type Day,
  type Exercise,
  GYM_EVENTS,
  GYM_KINDS,
  GYM_LIMITS,
  type Item,
  type MeasurementUnit,
  type Plan,
  planSchema,
  SECTION_KINDS,
  type Target,
  WEEKDAYS,
  type Weekday,
} from "./model";
import {
  deletePlanSpec,
  getPlanSpec,
  listPlansSpec,
  removeDaySpec,
  removeItemSpec,
  saveDaySpec,
  saveItemSpec,
  savePlanSpec,
  setActivePlanSpec,
} from "./spec";
import {
  type GymContext,
  type GymOperation,
  listAll,
  newId,
  optionalPort,
  recordsOf,
  requireOne,
  validationError,
  WORKSPACE,
} from "./store";

export const ARCHIVED_EXERCISE =
  "This exercise is archived. Bring it back before adding it to a plan.";
const DAY_FULL = `A day holds at most ${GYM_LIMITS.itemsPerDay} items.`;

export interface TargetInput {
  readonly sets: number;
  readonly reps?: number;
  readonly seconds?: number;
  readonly weight?: number;
}

export async function loadPlans(records: MiniAppRecords): Promise<Plan[]> {
  const plans = await listAll(records, WORKSPACE, COLLECTIONS.plans, planSchema);
  return plans.sort((a, b) => a.name.localeCompare(b.name));
}

export async function activePlan(records: MiniAppRecords): Promise<Plan | null> {
  return (await loadPlans(records)).find((plan) => plan.active) ?? null;
}

async function loadPlan(records: MiniAppRecords, planId: string) {
  return requireOne(records, WORKSPACE, COLLECTIONS.plans, planId, planSchema);
}

export async function writePlan(records: MiniAppRecords, plan: Plan): Promise<void> {
  await records.put({ scope: WORKSPACE, collection: COLLECTIONS.plans, id: plan.id, data: plan });
}

export function sortItems(items: readonly Item[]): Item[] {
  return [...items].sort(
    (a, b) =>
      SECTION_KINDS.indexOf(a.section) - SECTION_KINDS.indexOf(b.section) || a.order - b.order,
  );
}

export function sortDays(days: readonly Day[]): Day[] {
  return [...days].sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
}

function planViewOf(plan: Plan, exercises: readonly Exercise[]) {
  const names = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
  return {
    id: plan.id,
    name: plan.name,
    active: plan.active,
    days: sortDays(plan.days).map((day) => ({
      weekday: day.weekday,
      label: day.label,
      rest: day.rest,
      sections: SECTION_KINDS.map((section) => ({
        section,
        items: sortItems(day.items.filter((item) => item.section === section)).map((item) => ({
          ...item,
          exerciseName: names.get(item.exerciseId) ?? "",
        })),
      })),
    })),
  };
}

async function viewOf(records: MiniAppRecords, plan: Plan) {
  return { plan: planViewOf(plan, await loadExercises(records)) };
}

export function targetFor(unit: MeasurementUnit, input: TargetInput): Target {
  const weight = input.weight ?? null;
  switch (unit) {
    case "reps":
      if (input.reps === undefined) throw validationError("reps", "A reps exercise needs reps.");
      if (input.seconds !== undefined) {
        throw validationError("seconds", "A reps exercise takes reps, not seconds.");
      }
      return { sets: input.sets, reps: input.reps, seconds: null, weight };
    case "time":
      if (input.seconds === undefined) {
        throw validationError("seconds", "A time exercise needs seconds.");
      }
      if (input.reps !== undefined) {
        throw validationError("reps", "A time exercise takes seconds, not reps.");
      }
      return { sets: input.sets, reps: null, seconds: input.seconds, weight };
  }
}

function dayOf(plan: Plan, weekday: Weekday): Day {
  const day = plan.days.find((candidate) => candidate.weekday === weekday);
  if (day === undefined) throw new NotFoundError();
  return day;
}

function withDay(plan: Plan, day: Day): Plan {
  const others = plan.days.filter((candidate) => candidate.weekday !== day.weekday);
  return { ...plan, days: sortDays([...others, day]) };
}

function nextOrder(day: Day): number {
  return day.items.reduce((highest, item) => Math.max(highest, item.order + 1), 0);
}

function placeItem(day: Day, item: Item): Day {
  const known = day.items.some((candidate) => candidate.id === item.id);
  if (!known && day.items.length >= GYM_LIMITS.itemsPerDay) {
    throw validationError("itemId", DAY_FULL);
  }
  const items = known
    ? day.items.map((candidate) => (candidate.id === item.id ? item : candidate))
    : [...day.items, item];
  return { ...day, items };
}

export function createPlanOperations(): GymOperation[] {
  const listPlans = bindOperation(listPlansSpec, {
    async handle(ctx: GymContext) {
      const plans = await loadPlans(recordsOf(ctx));
      return {
        plans: plans.map((plan) => ({
          id: plan.id,
          name: plan.name,
          active: plan.active,
          trainingDays: plan.days.filter((day) => !day.rest).length,
        })),
      };
    },
  });

  const getPlan = bindOperation(getPlanSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      return viewOf(records, (await loadPlan(records, input.planId)).value);
    },
  });

  const savePlan = bindOperation(savePlanSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const existing =
        input.planId === undefined ? null : (await loadPlan(records, input.planId)).value;
      const plan: Plan = existing ?? { id: newId(), name: input.name, active: false, days: [] };
      const saved = { ...plan, name: input.name };
      await writePlan(records, saved);
      return viewOf(records, saved);
    },
  });

  const saveDay = bindOperation(saveDaySpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value: plan } = await loadPlan(records, input.planId);
      const items = plan.days.find((day) => day.weekday === input.weekday)?.items ?? [];
      const day: Day = { weekday: input.weekday, label: input.label, rest: input.rest, items };
      const saved = withDay(plan, day);
      await writePlan(records, saved);
      return viewOf(records, saved);
    },
  });

  const saveItem = bindOperation(saveItemSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value: plan } = await loadPlan(records, input.planId);
      const day = dayOf(plan, input.weekday);
      const { value: exercise } = await loadExercise(records, input.exerciseId);
      if (exercise.archived) throw validationError("exerciseId", ARCHIVED_EXERCISE);
      const existing = day.items.find((item) => item.id === input.itemId);
      if (input.itemId !== undefined && existing === undefined) throw new NotFoundError();
      const item: Item = {
        id: existing?.id ?? newId(),
        section: input.section,
        exerciseId: exercise.id,
        order: input.order ?? existing?.order ?? nextOrder(day),
        target: targetFor(exercise.unit, input),
      };
      const saved = withDay(plan, placeItem(day, item));
      await writePlan(records, saved);
      return viewOf(records, saved);
    },
  });

  const removeItem = bindOperation(removeItemSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value: plan } = await loadPlan(records, input.planId);
      const day = plan.days.find((candidate) =>
        candidate.items.some((item) => item.id === input.itemId),
      );
      if (day === undefined) throw new NotFoundError();
      const items = day.items.filter((item) => item.id !== input.itemId);
      const saved = withDay(plan, { ...day, items });
      await writePlan(records, saved);
      return viewOf(records, saved);
    },
  });

  const removeDay = bindOperation(removeDaySpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value: plan } = await loadPlan(records, input.planId);
      if (!plan.days.some((day) => day.weekday === input.weekday)) throw new NotFoundError();
      const saved = { ...plan, days: plan.days.filter((day) => day.weekday !== input.weekday) };
      await writePlan(records, saved);
      return viewOf(records, saved);
    },
  });

  const setActivePlan = bindOperation(setActivePlanSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value: chosen } = await loadPlan(records, input.planId);
      const wasActive = chosen.active;
      for (const plan of await loadPlans(records)) {
        const active = plan.id === chosen.id;
        if (plan.active !== active) await writePlan(records, { ...plan, active });
      }
      const saved = { ...chosen, active: true };
      if (!wasActive) {
        await optionalPort(ctx, "events.publish")?.publish({
          name: GYM_EVENTS.planActivated,
          subject: { kind: GYM_KINDS.plan, id: saved.id },
          data: { planId: saved.id },
        });
      }
      return viewOf(records, saved);
    },
  });

  const deletePlan = bindOperation(deletePlanSpec, {
    async handle(ctx: GymContext, input) {
      const deleted = await recordsOf(ctx).delete(WORKSPACE, COLLECTIONS.plans, input.planId);
      return { deleted };
    },
  });

  return [
    listPlans,
    getPlan,
    savePlan,
    saveDay,
    removeDay,
    saveItem,
    removeItem,
    setActivePlan,
    deletePlan,
  ];
}
