import { ConflictError, NotFoundError } from "@anbase/errors";
import { bindOperation, type MiniAppRecords } from "@khizana/host-sdk";
import {
  COLLECTIONS,
  type Exercise,
  exerciseSchema,
  type Machine,
  type MuscleGroup,
  machineSchema,
  muscleGroupSchema,
  type Plan,
  planSchema,
  sameName,
} from "./model";
import {
  addResourceSpec,
  archiveExerciseSpec,
  deleteExerciseSpec,
  deleteMachineSpec,
  deleteMuscleGroupSpec,
  getExerciseSpec,
  listExercisesSpec,
  listMachinesSpec,
  listMuscleGroupsSpec,
  removeResourceSpec,
  saveExerciseSpec,
  saveMachineSpec,
  saveMuscleGroupSpec,
} from "./spec";
import {
  type GymContext,
  type GymOperation,
  listAll,
  newId,
  recordsOf,
  requireOne,
  WORKSPACE,
} from "./store";

const ARCHIVE_INSTEAD =
  "This exercise has logged sets, so it cannot be deleted. Archive it with archive_exercise instead: it leaves the pickers and keeps its history.";
const IN_A_PLAN = "This exercise is used in a plan. Remove it from every plan first.";
const NAME_TAKEN = "Another exercise already has this name.";

function onExercises(label: string, count: number): string {
  return `This ${label} is on ${count} exercise${count === 1 ? "" : "s"}. Remove it from them first.`;
}

interface Library {
  readonly muscleGroups: readonly MuscleGroup[];
  readonly machines: readonly Machine[];
}

export async function loadExercises(records: MiniAppRecords): Promise<Exercise[]> {
  const all = await listAll(records, WORKSPACE, COLLECTIONS.exercises, exerciseSchema);
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadExercise(records: MiniAppRecords, exerciseId: string) {
  return requireOne(records, WORKSPACE, COLLECTIONS.exercises, exerciseId, exerciseSchema);
}

export async function saveExercise(records: MiniAppRecords, exercise: Exercise): Promise<void> {
  await records.put({
    scope: WORKSPACE,
    collection: COLLECTIONS.exercises,
    id: exercise.id,
    data: exercise,
  });
}

export async function loadLibrary(records: MiniAppRecords): Promise<Library> {
  const [muscleGroups, machines] = await Promise.all([
    listAll(records, WORKSPACE, COLLECTIONS.muscleGroups, muscleGroupSchema),
    listAll(records, WORKSPACE, COLLECTIONS.machines, machineSchema),
  ]);
  return { muscleGroups, machines };
}

function namesFor(ids: readonly string[], named: readonly { id: string; name: string }[]) {
  const byId = new Map(named.map(({ id, name }) => [id, { id, name }]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

function summaryOf(exercise: Exercise, library: Library) {
  return {
    id: exercise.id,
    name: exercise.name,
    unit: exercise.unit,
    archived: exercise.archived,
    muscleGroups: namesFor(exercise.muscleGroupIds, library.muscleGroups),
    machines: namesFor(exercise.machineIds, library.machines),
  };
}

async function detailOf(records: MiniAppRecords, exercise: Exercise) {
  const library = await loadLibrary(records);
  return { ...exercise, ...summaryOf(exercise, library), hasHistory: exercise.logged };
}

async function saveExerciseRecord(records: MiniAppRecords, exercise: Exercise) {
  await saveExercise(records, exercise);
  return { exercise: await detailOf(records, exercise) };
}

async function ensureMuscleGroup(records: MiniAppRecords, name: string): Promise<MuscleGroup> {
  const existing = await listAll(records, WORKSPACE, COLLECTIONS.muscleGroups, muscleGroupSchema);
  const match = existing.find((group) => sameName(group.name, name));
  if (match !== undefined) return match;
  const group: MuscleGroup = { id: newId(), name: name.trim() };
  await records.put({
    scope: WORKSPACE,
    collection: COLLECTIONS.muscleGroups,
    id: group.id,
    data: group,
  });
  return group;
}

async function ensureMachine(records: MiniAppRecords, name: string, notes = ""): Promise<Machine> {
  const existing = await listAll(records, WORKSPACE, COLLECTIONS.machines, machineSchema);
  const match = existing.find((machine) => sameName(machine.name, name));
  if (match !== undefined) return match;
  const machine: Machine = { id: newId(), name: name.trim(), notes };
  await records.put({
    scope: WORKSPACE,
    collection: COLLECTIONS.machines,
    id: machine.id,
    data: machine,
  });
  return machine;
}

async function usedInPlan(records: MiniAppRecords, exerciseId: string): Promise<boolean> {
  const plans: Plan[] = await listAll(records, WORKSPACE, COLLECTIONS.plans, planSchema);
  return plans.some((plan) =>
    plan.days.some((day) => day.items.some((item) => item.exerciseId === exerciseId)),
  );
}

function matchesFilters(
  exercise: Exercise,
  filters: { muscleGroupId?: string; machineId?: string; text?: string; includeArchived: boolean },
): boolean {
  if (exercise.archived && !filters.includeArchived) return false;
  if (
    filters.muscleGroupId !== undefined &&
    !exercise.muscleGroupIds.includes(filters.muscleGroupId)
  )
    return false;
  if (filters.machineId !== undefined && !exercise.machineIds.includes(filters.machineId))
    return false;
  const text = filters.text?.trim().toLowerCase() ?? "";
  return text === "" || exercise.name.toLowerCase().includes(text);
}

async function assertNameFree(records: MiniAppRecords, name: string, exerciseId: string) {
  const exercises = await loadExercises(records);
  const clash = exercises.some((other) => other.id !== exerciseId && sameName(other.name, name));
  if (clash) throw new ConflictError(NAME_TAKEN);
}

export function createLibraryOperations(): GymOperation[] {
  const listExercises = bindOperation(listExercisesSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const [exercises, library] = await Promise.all([
        loadExercises(records),
        loadLibrary(records),
      ]);
      return {
        exercises: exercises
          .filter((exercise) => matchesFilters(exercise, input))
          .map((exercise) => summaryOf(exercise, library)),
      };
    },
  });

  const getExercise = bindOperation(getExerciseSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value } = await loadExercise(records, input.exerciseId);
      return { exercise: await detailOf(records, value) };
    },
  });

  const saveExerciseOp = bindOperation(saveExerciseSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const existing =
        input.exerciseId === undefined
          ? null
          : (await loadExercise(records, input.exerciseId)).value;
      const id = existing?.id ?? newId();
      await assertNameFree(records, input.name, id);
      const groups = [];
      for (const name of input.muscleGroups) groups.push(await ensureMuscleGroup(records, name));
      const machines = [];
      for (const name of input.machines) machines.push(await ensureMachine(records, name));
      const exercise: Exercise = {
        id,
        name: input.name,
        unit: input.unit,
        muscleGroupIds: [...new Set(groups.map((group) => group.id))],
        machineIds: [...new Set(machines.map((machine) => machine.id))],
        equipment: input.equipment,
        howTo: input.howTo,
        resources: existing?.resources ?? [],
        archived: existing?.archived ?? false,
        logged: existing?.logged ?? false,
      };
      return saveExerciseRecord(records, exercise);
    },
  });

  const listMuscleGroups = bindOperation(listMuscleGroupsSpec, {
    async handle(ctx: GymContext) {
      const { muscleGroups } = await loadLibrary(recordsOf(ctx));
      return { muscleGroups: [...muscleGroups].sort((a, b) => a.name.localeCompare(b.name)) };
    },
  });

  const deleteMuscleGroup = bindOperation(deleteMuscleGroupSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const exercises = await loadExercises(records);
      const using = exercises.filter((exercise) =>
        exercise.muscleGroupIds.includes(input.muscleGroupId),
      );
      if (using.length > 0) throw new ConflictError(onExercises("muscle group", using.length));
      const deleted = await records.delete(
        WORKSPACE,
        COLLECTIONS.muscleGroups,
        input.muscleGroupId,
      );
      return { deleted };
    },
  });

  const saveMuscleGroup = bindOperation(saveMuscleGroupSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      if (input.muscleGroupId === undefined) {
        return { muscleGroup: await ensureMuscleGroup(records, input.name) };
      }
      await requireOne(
        records,
        WORKSPACE,
        COLLECTIONS.muscleGroups,
        input.muscleGroupId,
        muscleGroupSchema,
      );
      const muscleGroup: MuscleGroup = { id: input.muscleGroupId, name: input.name };
      await records.put({
        scope: WORKSPACE,
        collection: COLLECTIONS.muscleGroups,
        id: muscleGroup.id,
        data: muscleGroup,
      });
      return { muscleGroup };
    },
  });

  const listMachines = bindOperation(listMachinesSpec, {
    async handle(ctx: GymContext) {
      const { machines } = await loadLibrary(recordsOf(ctx));
      return { machines: [...machines].sort((a, b) => a.name.localeCompare(b.name)) };
    },
  });

  const saveMachine = bindOperation(saveMachineSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      if (input.machineId === undefined) {
        return { machine: await ensureMachine(records, input.name, input.notes) };
      }
      await requireOne(records, WORKSPACE, COLLECTIONS.machines, input.machineId, machineSchema);
      const machine: Machine = { id: input.machineId, name: input.name, notes: input.notes };
      await records.put({
        scope: WORKSPACE,
        collection: COLLECTIONS.machines,
        id: machine.id,
        data: machine,
      });
      return { machine };
    },
  });

  const deleteMachine = bindOperation(deleteMachineSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const exercises = await loadExercises(records);
      const using = exercises.filter((exercise) => exercise.machineIds.includes(input.machineId));
      if (using.length > 0) throw new ConflictError(onExercises("machine", using.length));
      const deleted = await records.delete(WORKSPACE, COLLECTIONS.machines, input.machineId);
      return { deleted };
    },
  });

  const addResource = bindOperation(addResourceSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value } = await loadExercise(records, input.exerciseId);
      const resource = { id: newId(), title: input.title, url: input.url };
      return saveExerciseRecord(records, { ...value, resources: [...value.resources, resource] });
    },
  });

  const removeResource = bindOperation(removeResourceSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value } = await loadExercise(records, input.exerciseId);
      const resources = value.resources.filter((resource) => resource.id !== input.resourceId);
      if (resources.length === value.resources.length) throw new NotFoundError();
      return saveExerciseRecord(records, { ...value, resources });
    },
  });

  const archiveExercise = bindOperation(archiveExerciseSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value } = await loadExercise(records, input.exerciseId);
      return saveExerciseRecord(records, { ...value, archived: input.archived });
    },
  });

  const deleteExercise = bindOperation(deleteExerciseSpec, {
    async handle(ctx: GymContext, input) {
      const records = recordsOf(ctx);
      const { value } = await loadExercise(records, input.exerciseId);
      if (value.logged) throw new ConflictError(ARCHIVE_INSTEAD);
      if (await usedInPlan(records, input.exerciseId)) throw new ConflictError(IN_A_PLAN);
      const deleted = await records.delete(WORKSPACE, COLLECTIONS.exercises, input.exerciseId);
      return { deleted };
    },
  });

  return [
    listExercises,
    getExercise,
    saveExerciseOp,
    listMuscleGroups,
    saveMuscleGroup,
    deleteMuscleGroup,
    listMachines,
    saveMachine,
    deleteMachine,
    addResource,
    removeResource,
    archiveExercise,
    deleteExercise,
  ];
}
