import { createOperationClient } from "@khizana/host-sdk";
import {
  addResourceSpec,
  archiveExerciseSpec,
  completeItemSpec,
  deleteExerciseSpec,
  finishSessionSpec,
  GYM_APP_ID,
  getExerciseSpec,
  getHistorySpec,
  getPlanSpec,
  getTodaySpec,
  listExercisesSpec,
  listMachinesSpec,
  listMuscleGroupsSpec,
  listPlansSpec,
  logSetSpec,
  removeItemSpec,
  removeResourceSpec,
  removeSetSpec,
  saveDaySpec,
  saveExerciseSpec,
  saveItemSpec,
  saveMachineSpec,
  saveMuscleGroupSpec,
  savePlanSpec,
  setActivePlanSpec,
} from "@khizana/mini-app-gym";
import type { z } from "zod";
import { fetchOperation, wrapOperation as wrap } from "@/lib/operation-fetch";

export type TodayView = z.output<typeof getTodaySpec.output>;
export type TodaySection = TodayView["sections"][number];
export type TodayEntry = TodaySection["entries"][number];
export type ExerciseList = z.output<typeof listExercisesSpec.output>;
export type ExerciseSummary = ExerciseList["exercises"][number];
export type ExerciseDetail = z.output<typeof getExerciseSpec.output>["exercise"];
export type MuscleGroupList = z.output<typeof listMuscleGroupsSpec.output>;
export type MachineList = z.output<typeof listMachinesSpec.output>;
export type PlanList = z.output<typeof listPlansSpec.output>;
export type PlanSummary = PlanList["plans"][number];
export type PlanView = z.output<typeof getPlanSpec.output>["plan"];
export type PlanDay = PlanView["days"][number];
export type PlanItem = PlanDay["sections"][number]["items"][number];
export type HistoryView = z.output<typeof getHistorySpec.output>;
export type HistorySession = HistoryView["sessions"][number];
export type HistorySet = HistorySession["entries"][number]["sets"][number];

export type SaveExerciseInput = z.input<typeof saveExerciseSpec.input>;
export type AddResourceInput = z.input<typeof addResourceSpec.input>;
export type RemoveResourceInput = z.input<typeof removeResourceSpec.input>;
export type ArchiveExerciseInput = z.input<typeof archiveExerciseSpec.input>;
export type SaveMachineInput = z.input<typeof saveMachineSpec.input>;
export type SavePlanInput = z.input<typeof savePlanSpec.input>;
export type SaveDayInput = z.input<typeof saveDaySpec.input>;
export type SaveItemInput = z.input<typeof saveItemSpec.input>;
export type RemoveItemInput = z.input<typeof removeItemSpec.input>;
export type LogSetInput = z.input<typeof logSetSpec.input>;
export type RemoveSetInput = z.input<typeof removeSetSpec.input>;
export type CompleteItemInput = z.input<typeof completeItemSpec.input>;
export type FinishSessionInput = z.input<typeof finishSessionSpec.input>;

export function gymApi(workspaceId: string) {
  const call = createOperationClient(fetchOperation, workspaceId, GYM_APP_ID);
  return {
    exercises: () => wrap(call(listExercisesSpec, { includeArchived: true })),
    exercise: (exerciseId: string) => wrap(call(getExerciseSpec, { exerciseId })),
    saveExercise: (input: SaveExerciseInput) => wrap(call(saveExerciseSpec, input)),
    addResource: (input: AddResourceInput) => wrap(call(addResourceSpec, input)),
    removeResource: (input: RemoveResourceInput) => wrap(call(removeResourceSpec, input)),
    archiveExercise: (input: ArchiveExerciseInput) => wrap(call(archiveExerciseSpec, input)),
    deleteExercise: (exerciseId: string) =>
      wrap(call(deleteExerciseSpec, { exerciseId, confirm: true })),
    muscleGroups: () => wrap(call(listMuscleGroupsSpec, {})),
    saveMuscleGroup: (name: string) => wrap(call(saveMuscleGroupSpec, { name })),
    machines: () => wrap(call(listMachinesSpec, {})),
    saveMachine: (input: SaveMachineInput) => wrap(call(saveMachineSpec, input)),
    plans: () => wrap(call(listPlansSpec, {})),
    plan: (planId: string) => wrap(call(getPlanSpec, { planId })),
    savePlan: (input: SavePlanInput) => wrap(call(savePlanSpec, input)),
    saveDay: (input: SaveDayInput) => wrap(call(saveDaySpec, input)),
    saveItem: (input: SaveItemInput) => wrap(call(saveItemSpec, input)),
    removeItem: (input: RemoveItemInput) => wrap(call(removeItemSpec, input)),
    setActivePlan: (planId: string) => wrap(call(setActivePlanSpec, { planId })),
    today: (date: string) => wrap(call(getTodaySpec, { date })),
    logSet: (input: LogSetInput) => wrap(call(logSetSpec, input)),
    removeSet: (input: RemoveSetInput) => wrap(call(removeSetSpec, input)),
    completeItem: (input: CompleteItemInput) => wrap(call(completeItemSpec, input)),
    finishSession: (input: FinishSessionInput) => wrap(call(finishSessionSpec, input)),
    exerciseHistory: (exerciseId: string) => wrap(call(getHistorySpec, { exerciseId })),
    dayHistory: (date: string) => wrap(call(getHistorySpec, { from: date, to: date })),
  };
}

export type GymApi = ReturnType<typeof gymApi>;
