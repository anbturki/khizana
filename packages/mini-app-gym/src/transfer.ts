import { UnprocessableError } from "@anbase/errors";
import { bindOperation, type MiniAppRecords } from "@khizana/host-sdk";
import { loadExercises, loadLibrary } from "./library";
import {
  COLLECTIONS,
  type Exercise,
  type Item,
  type Machine,
  type MeasurementUnit,
  type MuscleGroup,
  nameKey,
  type Plan,
  type Resource,
  type SectionKind,
  type Weekday,
} from "./model";
import { ARCHIVED_EXERCISE, loadPlans, sortDays, sortItems, targetFor, writePlan } from "./plans";
import { type GymContext, type GymOperation, newId, recordsOf, WORKSPACE } from "./store";
import type {
  ExerciseTransfer,
  MachineTransfer,
  PlanItemTransfer,
  PlanTransfer,
} from "./transfer-model";
import {
  exportExercisesSpec,
  exportMachinesSpec,
  exportPlansSpec,
  importExercisesSpec,
  importMachinesSpec,
  importPlansSpec,
} from "./transfer-spec";

const IMPORT_OUTCOMES = ["created", "updated", "unchanged"] as const;
type ImportOutcome = (typeof IMPORT_OUTCOMES)[number];
const [CREATED, UPDATED, UNCHANGED] = IMPORT_OUTCOMES;

interface Issue {
  readonly path: string;
  readonly message: string;
}

function emptyTally(): Record<ImportOutcome, number> {
  return { created: 0, updated: 0, unchanged: 0 };
}

function outcomeOf(exists: boolean, same: boolean): ImportOutcome {
  if (!exists) return CREATED;
  return same ? UNCHANGED : UPDATED;
}

function throwIssues(issues: readonly Issue[]): void {
  if (issues.length > 0) throw new UnprocessableError(issues);
}

function assertUniqueNames(items: readonly { readonly name: string }[]): void {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  items.forEach((item, index) => {
    const key = nameKey(item.name);
    if (seen.has(key)) {
      issues.push({ path: `items.${index}.name`, message: `"${item.name}" appears twice.` });
    }
    seen.add(key);
  });
  throwIssues(issues);
}

function byName<T extends { readonly name: string }>(values: readonly T[]): Map<string, T> {
  return new Map(values.map((value) => [nameKey(value.name), value]));
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function sameResources(a: readonly Resource[], b: readonly Resource[]): boolean {
  return (
    a.length === b.length &&
    a.every((resource, index) => {
      const other = b[index];
      return resource.title === other?.title && resource.url === other.url;
    })
  );
}

function sameExercise(a: Exercise, b: Exercise): boolean {
  return (
    a.name === b.name &&
    a.unit === b.unit &&
    a.equipment === b.equipment &&
    a.howTo === b.howTo &&
    a.archived === b.archived &&
    sameIds(a.muscleGroupIds, b.muscleGroupIds) &&
    sameIds(a.machineIds, b.machineIds) &&
    sameResources(a.resources, b.resources)
  );
}

async function muscleGroupIdFor(
  records: MiniAppRecords,
  known: Map<string, MuscleGroup>,
  name: string,
): Promise<string> {
  const match = known.get(nameKey(name));
  if (match !== undefined) return match.id;
  const group: MuscleGroup = { id: newId(), name: name.trim() };
  await records.put({
    scope: WORKSPACE,
    collection: COLLECTIONS.muscleGroups,
    id: group.id,
    data: group,
  });
  known.set(nameKey(name), group);
  return group.id;
}

async function machineIdFor(
  records: MiniAppRecords,
  known: Map<string, Machine>,
  name: string,
): Promise<string> {
  const match = known.get(nameKey(name));
  if (match !== undefined) return match.id;
  const machine: Machine = { id: newId(), name: name.trim(), notes: "" };
  await records.put({
    scope: WORKSPACE,
    collection: COLLECTIONS.machines,
    id: machine.id,
    data: machine,
  });
  known.set(nameKey(name), machine);
  return machine.id;
}

function resourcesFor(item: ExerciseTransfer, current: Exercise | undefined): Resource[] {
  const knownIds = new Map(
    (current?.resources ?? []).map((resource) => [resource.url, resource.id]),
  );
  return item.resources.map(({ title, url }) => ({ id: knownIds.get(url) ?? newId(), title, url }));
}

function exerciseTransferOf(
  exercise: Exercise,
  groups: ReadonlyMap<string, string>,
  machines: ReadonlyMap<string, string>,
): ExerciseTransfer {
  return {
    name: exercise.name,
    unit: exercise.unit,
    muscleGroups: exercise.muscleGroupIds.flatMap((id) => groups.get(id) ?? []),
    machines: exercise.machineIds.flatMap((id) => machines.get(id) ?? []),
    equipment: exercise.equipment,
    howTo: exercise.howTo,
    resources: exercise.resources.map(({ title, url }) => ({ title, url })),
    archived: exercise.archived,
  };
}

function planTransferOf(plan: Plan, exerciseNames: ReadonlyMap<string, string>): PlanTransfer {
  return {
    name: plan.name,
    days: sortDays(plan.days).map((day) => ({
      weekday: day.weekday,
      label: day.label,
      rest: day.rest,
      items: sortItems(day.items).map((item) => ({
        section: item.section,
        exercise: exerciseNames.get(item.exerciseId) ?? "",
        sets: item.target.sets,
        reps: item.target.reps,
        seconds: item.target.seconds,
        weight: item.target.weight,
      })),
    })),
  };
}

function poolKey(weekday: Weekday, section: SectionKind, exerciseId: string): string {
  return `${weekday}|${section}|${exerciseId}`;
}

/** Items keep their id when a re-import still has the same exercise in the same slot, so a logged session stays linked. */
function itemIdPool(current: Plan | undefined): Map<string, string[]> {
  const pool = new Map<string, string[]>();
  for (const day of current?.days ?? []) {
    for (const item of sortItems(day.items)) {
      const key = poolKey(day.weekday, item.section, item.exerciseId);
      pool.set(key, [...(pool.get(key) ?? []), item.id]);
    }
  }
  return pool;
}

interface DayScope {
  readonly weekday: Weekday;
  readonly exercises: ReadonlyMap<string, Exercise>;
  readonly idPool: Map<string, string[]>;
  readonly orders: Map<SectionKind, number>;
  readonly issues: Issue[];
}

function targetOrIssue(
  unit: MeasurementUnit,
  entry: PlanItemTransfer,
  path: string,
  issues: Issue[],
) {
  try {
    return targetFor(unit, {
      sets: entry.sets,
      reps: entry.reps ?? undefined,
      seconds: entry.seconds ?? undefined,
      weight: entry.weight ?? undefined,
    });
  } catch (error) {
    if (!(error instanceof UnprocessableError)) throw error;
    issues.push(...error.issues.map((issue) => ({ ...issue, path: `${path}.${issue.path}` })));
    return null;
  }
}

function buildItem(entry: PlanItemTransfer, path: string, scope: DayScope): Item | null {
  const exercise = scope.exercises.get(nameKey(entry.exercise));
  if (exercise === undefined) {
    scope.issues.push({
      path: `${path}.exercise`,
      message: `No exercise is named "${entry.exercise}". Import the exercises first.`,
    });
    return null;
  }
  if (exercise.archived) {
    scope.issues.push({ path: `${path}.exercise`, message: ARCHIVED_EXERCISE });
    return null;
  }
  const target = targetOrIssue(exercise.unit, entry, path, scope.issues);
  if (target === null) return null;
  const order = scope.orders.get(entry.section) ?? 0;
  scope.orders.set(entry.section, order + 1);
  const key = poolKey(scope.weekday, entry.section, exercise.id);
  return {
    id: scope.idPool.get(key)?.shift() ?? newId(),
    section: entry.section,
    exerciseId: exercise.id,
    order,
    target,
  };
}

function buildPlan(
  item: PlanTransfer,
  index: number,
  current: Plan | undefined,
  exercises: ReadonlyMap<string, Exercise>,
  issues: Issue[],
): Plan {
  const idPool = itemIdPool(current);
  const seenDays = new Set<Weekday>();
  const days = item.days.map((day, dayIndex) => {
    const dayPath = `items.${index}.days.${dayIndex}`;
    if (seenDays.has(day.weekday)) {
      issues.push({ path: `${dayPath}.weekday`, message: `${day.weekday} appears twice.` });
    }
    seenDays.add(day.weekday);
    const scope: DayScope = {
      weekday: day.weekday,
      exercises,
      idPool,
      orders: new Map(),
      issues,
    };
    const items = day.items.flatMap(
      (entry, entryIndex) => buildItem(entry, `${dayPath}.items.${entryIndex}`, scope) ?? [],
    );
    return { weekday: day.weekday, label: day.label, rest: day.rest, items };
  });
  return {
    id: current?.id ?? newId(),
    name: item.name,
    active: current?.active ?? false,
    days: sortDays(days),
  };
}

export function createTransferOperations(): GymOperation[] {
  const importMachines = bindOperation(importMachinesSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      assertUniqueNames(input.items);
      const known = byName((await loadLibrary(records)).machines);
      const tally = emptyTally();
      for (const item of input.items) {
        const current = known.get(nameKey(item.name));
        const machine: Machine = { id: current?.id ?? newId(), name: item.name, notes: item.notes };
        const same = current?.name === machine.name && current.notes === machine.notes;
        const outcome = outcomeOf(current !== undefined, same);
        tally[outcome] += 1;
        if (outcome === UNCHANGED) continue;
        await records.put({
          scope: WORKSPACE,
          collection: COLLECTIONS.machines,
          id: machine.id,
          data: machine,
        });
      }
      return tally;
    },
  });

  const exportMachines = bindOperation(exportMachinesSpec, {
    async handle(ctx: GymContext) {
      const { machines } = await loadLibrary(recordsOf(ctx));
      const items: MachineTransfer[] = [...machines]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ name, notes }) => ({ name, notes }));
      return { items };
    },
  });

  const importExercises = bindOperation(importExercisesSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      assertUniqueNames(input.items);
      const library = await loadLibrary(records);
      const groups = byName(library.muscleGroups);
      const machines = byName(library.machines);
      const existing = byName(await loadExercises(records));
      const tally = emptyTally();
      for (const item of input.items) {
        const current = existing.get(nameKey(item.name));
        const muscleGroupIds = new Set<string>();
        for (const name of item.muscleGroups) {
          muscleGroupIds.add(await muscleGroupIdFor(records, groups, name));
        }
        const machineIds = new Set<string>();
        for (const name of item.machines) {
          machineIds.add(await machineIdFor(records, machines, name));
        }
        const exercise: Exercise = {
          id: current?.id ?? newId(),
          name: item.name,
          unit: item.unit,
          muscleGroupIds: [...muscleGroupIds],
          machineIds: [...machineIds],
          equipment: item.equipment,
          howTo: item.howTo,
          resources: resourcesFor(item, current),
          archived: item.archived,
          logged: current?.logged ?? false,
        };
        const same = current !== undefined && sameExercise(current, exercise);
        const outcome = outcomeOf(current !== undefined, same);
        tally[outcome] += 1;
        if (outcome === UNCHANGED) continue;
        await records.put({
          scope: WORKSPACE,
          collection: COLLECTIONS.exercises,
          id: exercise.id,
          data: exercise,
        });
      }
      return tally;
    },
  });

  const exportExercises = bindOperation(exportExercisesSpec, {
    async handle(ctx: GymContext) {
      const records = recordsOf(ctx);
      const library = await loadLibrary(records);
      const groups = new Map(library.muscleGroups.map((group) => [group.id, group.name]));
      const machines = new Map(library.machines.map((machine) => [machine.id, machine.name]));
      const exercises = await loadExercises(records);
      return { items: exercises.map((exercise) => exerciseTransferOf(exercise, groups, machines)) };
    },
  });

  const importPlans = bindOperation(importPlansSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      assertUniqueNames(input.items);
      const exercises = await loadExercises(records);
      const exercisesByName = byName(exercises);
      const exerciseNames = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
      const existing = byName(await loadPlans(records));
      const issues: Issue[] = [];
      const candidates = input.items.map((item, index) => {
        const current = existing.get(nameKey(item.name));
        return { current, plan: buildPlan(item, index, current, exercisesByName, issues) };
      });
      throwIssues(issues);
      const tally = emptyTally();
      for (const { current, plan } of candidates) {
        const same =
          current !== undefined &&
          JSON.stringify(planTransferOf(current, exerciseNames)) ===
            JSON.stringify(planTransferOf(plan, exerciseNames));
        const outcome = outcomeOf(current !== undefined, same);
        tally[outcome] += 1;
        if (outcome !== UNCHANGED) await writePlan(records, plan);
      }
      return tally;
    },
  });

  const exportPlans = bindOperation(exportPlansSpec, {
    async handle(ctx: GymContext) {
      const records = recordsOf(ctx);
      const exercises = await loadExercises(records);
      const exerciseNames = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
      const plans = await loadPlans(records);
      return { items: plans.map((plan) => planTransferOf(plan, exerciseNames)) };
    },
  });

  return [
    importMachines,
    exportMachines,
    importExercises,
    exportExercises,
    importPlans,
    exportPlans,
  ];
}
