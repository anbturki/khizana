"use client";

import type { LessonStep } from "@khizana/mini-app-client-call-practice";
import { useApiMutation, useApiQuery } from "@/lib/query";
import {
  type AttemptResult,
  type CallLibrary,
  type CheckInput,
  type ProgressView,
  practiceApi,
  type RoundResult,
  type StructureCheck,
  type SubmitInput,
  type TodayView,
} from "./api";
import { practiceKeys } from "./keys";

export { practiceKeys };

export function useToday(workspaceId: string) {
  return useApiQuery<TodayView>({
    queryKey: practiceKeys.detail(`${workspaceId}:today`),
    queryFn: () => practiceApi(workspaceId).today(),
  });
}

export function useCallLibrary(workspaceId: string) {
  return useApiQuery<CallLibrary>({
    queryKey: practiceKeys.detail(`${workspaceId}:library`),
    queryFn: () => practiceApi(workspaceId).library(),
  });
}

export function useProgress(workspaceId: string) {
  return useApiQuery<ProgressView>({
    queryKey: practiceKeys.detail(`${workspaceId}:progress`),
    queryFn: () => practiceApi(workspaceId).progress(),
  });
}

const progressKeys = (workspaceId: string) => [
  practiceKeys.detail(`${workspaceId}:progress`),
  practiceKeys.detail(`${workspaceId}:today`),
];

export function useSubmitAttempt(workspaceId: string) {
  return useApiMutation<AttemptResult, SubmitInput>({
    mutationFn: (input) => practiceApi(workspaceId).submit(input),
    invalidateKeys: [practiceKeys.detail(`${workspaceId}:progress`)],
  });
}

export function useCheckStructure(workspaceId: string) {
  return useApiMutation<StructureCheck, CheckInput>({
    mutationFn: (input) => practiceApi(workspaceId).check(input),
  });
}

export function useCompleteSession(workspaceId: string) {
  return useApiMutation<{ completed: boolean; streak: number }, void>({
    mutationFn: () => practiceApi(workspaceId).complete(),
    invalidateKeys: progressKeys(workspaceId),
  });
}

export function useImportCalls(workspaceId: string) {
  return useApiMutation<
    { created: number; updated: number; unchanged: number },
    readonly unknown[]
  >({
    mutationFn: (items) => practiceApi(workspaceId).importCalls(items),
    invalidateKeys: [
      practiceKeys.detail(`${workspaceId}:library`),
      practiceKeys.detail(`${workspaceId}:today`),
    ],
  });
}

export function useResetProgress(workspaceId: string) {
  return useApiMutation<{ cleared: number }, void>({
    mutationFn: () => practiceApi(workspaceId).reset(),
    invalidateKeys: progressKeys(workspaceId),
  });
}

export function useFinishRound(workspaceId: string) {
  return useApiMutation<RoundResult, 1 | 2>({
    mutationFn: (round) => practiceApi(workspaceId).finishRound(round),
    invalidateKeys: progressKeys(workspaceId),
  });
}

export function useRecordCallResult(workspaceId: string) {
  return useApiMutation<{ best: number }, { callId: string; average: number }>({
    mutationFn: ({ callId, average }) => practiceApi(workspaceId).recordResult(callId, average),
    invalidateKeys: [practiceKeys.detail(`${workspaceId}:progress`)],
  });
}

export function useLoadStarterCalls(workspaceId: string) {
  return useApiMutation<{ created: number; updated: number; unchanged: number }, void>({
    mutationFn: () => practiceApi(workspaceId).loadStarter(),
    invalidateKeys: [
      practiceKeys.detail(`${workspaceId}:library`),
      practiceKeys.detail(`${workspaceId}:today`),
    ],
  });
}

export function useRecordLesson(workspaceId: string) {
  return useApiMutation<
    { best: number; passed: boolean },
    { callId: string; step: LessonStep; average: number }
  >({
    mutationFn: (input) => practiceApi(workspaceId).recordLesson(input),
    invalidateKeys: [practiceKeys.detail(`${workspaceId}:progress`)],
  });
}
