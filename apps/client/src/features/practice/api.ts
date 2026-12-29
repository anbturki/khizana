import { createOperationClient } from "@khizana/host-sdk";
import {
  checkStructureSpec,
  completeSessionSpec,
  exportCallsSpec,
  finishRoundSpec,
  getProgressSpec,
  getTodaySpec,
  importCallsSpec,
  loadStarterCallsSpec,
  PRACTICE_APP_ID,
  recordCallResultSpec,
  recordLessonSpec,
  resetProgressSpec,
  submitAttemptSpec,
} from "@khizana/mini-app-client-call-practice";
import type { z } from "zod";
import { fetchOperation, wrapOperation as wrap } from "@/lib/operation-fetch";

export type TodayView = z.output<typeof getTodaySpec.output>;
export type CallLibrary = z.output<typeof exportCallsSpec.output>;
export type ProgressView = z.output<typeof getProgressSpec.output>;
export type AttemptResult = z.output<typeof submitAttemptSpec.output>;
export type StructureCheck = z.output<typeof checkStructureSpec.output>;
export type RoundResult = z.output<typeof finishRoundSpec.output>;
export type SubmitInput = z.input<typeof submitAttemptSpec.input>;
export type CheckInput = z.input<typeof checkStructureSpec.input>;

export function practiceApi(workspaceId: string) {
  const call = createOperationClient(fetchOperation, workspaceId, PRACTICE_APP_ID);
  return {
    today: () => wrap(call(getTodaySpec, {})),
    library: () => wrap(call(exportCallsSpec, {})),
    progress: () => wrap(call(getProgressSpec, {})),
    submit: (input: SubmitInput) => wrap(call(submitAttemptSpec, input)),
    complete: () => wrap(call(completeSessionSpec, {})),
    finishRound: (round: 1 | 2) => wrap(call(finishRoundSpec, { round })),
    recordResult: (callId: string, average: number) =>
      wrap(call(recordCallResultSpec, { callId, average })),
    recordLesson: (input: z.input<typeof recordLessonSpec.input>) =>
      wrap(call(recordLessonSpec, input)),
    loadStarter: () => wrap(call(loadStarterCallsSpec, {})),
    check: (input: CheckInput) => wrap(call(checkStructureSpec, input)),
    importCalls: (items: readonly unknown[]) => wrap(call(importCallsSpec, { items: [...items] })),
    reset: () => wrap(call(resetProgressSpec, { confirm: true })),
  };
}
