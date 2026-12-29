import {
  type Call,
  LESSON_STEPS,
  type LessonStep,
  PASS_MARKS,
  type PathEntry,
} from "@khizana/mini-app-client-call-practice";

export type PathState = Readonly<Record<string, PathEntry>>;
export const CALL_STATUSES = ["passed", "inProgress", "ready", "locked"] as const;
export type CallStatus = (typeof CALL_STATUSES)[number];

export function isUnlocked(calls: readonly Call[], path: PathState, index: number): boolean {
  if (index === 0) return true;
  const previous = calls[index - 1];
  return previous !== undefined && path[previous.id]?.passed === true;
}

export function stepDone(entry: PathEntry | undefined, step: LessonStep): boolean {
  if (entry === undefined) return false;
  if (step === "checkpoint") return entry.passed;
  return (entry.steps[step] ?? 0) >= PASS_MARKS.levelUp;
}

/** The first step of the call that is not yet done; the last one when all are. */
export function currentStep(entry: PathEntry | undefined): { step: LessonStep; index: number } {
  const index = LESSON_STEPS.findIndex((step) => !stepDone(entry, step));
  const at = index === -1 ? LESSON_STEPS.length - 1 : index;
  return { step: LESSON_STEPS[at] ?? "checkpoint", index: at };
}

export function callStatus(calls: readonly Call[], path: PathState, index: number): CallStatus {
  const call = calls[index];
  if (call === undefined) return "locked";
  const entry = path[call.id];
  if (entry?.passed === true) return "passed";
  if (!isUnlocked(calls, path, index)) return "locked";
  const started = entry !== undefined && Object.keys(entry.steps).length > 0;
  return started ? "inProgress" : "ready";
}

/** The call the member should continue: the first unlocked call that is not passed. */
export function nextOnPath(calls: readonly Call[], path: PathState) {
  for (let i = 0; i < calls.length; i += 1) {
    const call = calls[i];
    if (call === undefined || callStatus(calls, path, i) === "passed") continue;
    if (!isUnlocked(calls, path, i)) return null;
    return { call, ...currentStep(path[call.id]) };
  }
  return null;
}
