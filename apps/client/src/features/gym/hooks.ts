"use client";

import { useWorkspace } from "@/features/workspaces/workspace-context";
import type { ContractResponse } from "@/lib/contract-fetch";
import { useApiMutation, useApiQuery } from "@/lib/query";
import {
  type AddResourceInput,
  type ArchiveExerciseInput,
  type CompleteItemInput,
  type FinishSessionInput,
  type GymApi,
  gymApi,
  type LogSetInput,
  type RemoveItemInput,
  type RemoveResourceInput,
  type RemoveSetInput,
  type SaveDayInput,
  type SaveExerciseInput,
  type SaveItemInput,
  type SaveMachineInput,
  type SavePlanInput,
} from "./api";
import { GYM_LISTS, GYM_RECORDS, type GymList, gymKeys, gymListKey, gymRecordKey } from "./keys";

type Read<T> = (api: GymApi) => Promise<ContractResponse<T>>;

function useGymRead<T>(key: (workspaceId: string) => readonly unknown[], read: Read<T>) {
  const { workspace } = useWorkspace();
  return useApiQuery<T>({
    queryKey: key(workspace.id),
    queryFn: () => read(gymApi(workspace.id)),
  });
}

function useGymList<T>(list: GymList, read: Read<T>) {
  return useGymRead((workspaceId) => gymListKey(workspaceId, list), read);
}

export const useExercises = () => useGymList(GYM_LISTS.exercises, (api) => api.exercises());
export const useMuscleGroups = () =>
  useGymList(GYM_LISTS.muscleGroups, (api) => api.muscleGroups());
export const useMachines = () => useGymList(GYM_LISTS.machines, (api) => api.machines());
export const usePlans = () => useGymList(GYM_LISTS.plans, (api) => api.plans());

export const useExercise = (exerciseId: string) =>
  useGymRead(
    (workspaceId) => gymRecordKey(workspaceId, GYM_RECORDS.exercise, exerciseId),
    (api) => api.exercise(exerciseId),
  );

export const usePlan = (planId: string) =>
  useGymRead(
    (workspaceId) => gymRecordKey(workspaceId, GYM_RECORDS.plan, planId),
    (api) => api.plan(planId),
  );

export const useToday = (date: string) =>
  useGymRead(
    (workspaceId) => gymRecordKey(workspaceId, GYM_RECORDS.today, date),
    (api) => api.today(date),
  );

export const useExerciseHistory = (exerciseId: string) =>
  useGymRead(
    (workspaceId) => gymRecordKey(workspaceId, GYM_RECORDS.exerciseHistory, exerciseId),
    (api) => api.exerciseHistory(exerciseId),
  );

export const useDayHistory = (date: string) =>
  useGymRead(
    (workspaceId) => gymRecordKey(workspaceId, GYM_RECORDS.dayHistory, date),
    (api) => api.dayHistory(date),
  );

// One write can change what several reads show (a set moves today, history and the exercise),
// so every write refreshes whichever Gym reads are on screen.
function useGymWrite<T, V>(write: (api: GymApi, variables: V) => Promise<ContractResponse<T>>) {
  const { workspace } = useWorkspace();
  return useApiMutation<T, V>({
    mutationFn: (variables) => write(gymApi(workspace.id), variables),
    invalidateKeys: [gymKeys.all],
  });
}

export const useSaveExercise = () =>
  useGymWrite((api, input: SaveExerciseInput) => api.saveExercise(input));
export const useAddResource = () =>
  useGymWrite((api, input: AddResourceInput) => api.addResource(input));
export const useRemoveResource = () =>
  useGymWrite((api, input: RemoveResourceInput) => api.removeResource(input));
export const useArchiveExercise = () =>
  useGymWrite((api, input: ArchiveExerciseInput) => api.archiveExercise(input));
export const useDeleteExercise = () =>
  useGymWrite((api, exerciseId: string) => api.deleteExercise(exerciseId));
export const useSaveMuscleGroup = () =>
  useGymWrite((api, name: string) => api.saveMuscleGroup(name));
export const useSaveMachine = () =>
  useGymWrite((api, input: SaveMachineInput) => api.saveMachine(input));
export const useSavePlan = () => useGymWrite((api, input: SavePlanInput) => api.savePlan(input));
export const useSaveDay = () => useGymWrite((api, input: SaveDayInput) => api.saveDay(input));
export const useSaveItem = () => useGymWrite((api, input: SaveItemInput) => api.saveItem(input));
export const useRemoveItem = () =>
  useGymWrite((api, input: RemoveItemInput) => api.removeItem(input));
export const useSetActivePlan = () =>
  useGymWrite((api, planId: string) => api.setActivePlan(planId));
export const useLogSet = () => useGymWrite((api, input: LogSetInput) => api.logSet(input));
export const useRemoveSet = () => useGymWrite((api, input: RemoveSetInput) => api.removeSet(input));
export const useCompleteItem = () =>
  useGymWrite((api, input: CompleteItemInput) => api.completeItem(input));
export const useFinishSession = () =>
  useGymWrite((api, input: FinishSessionInput) => api.finishSession(input));
