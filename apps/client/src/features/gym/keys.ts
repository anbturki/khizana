import { createQueryKeyFactory } from "@anbase/query";

export const gymKeys = createQueryKeyFactory("gym");

/** Lists that need no argument; the page prefetches some of them under these same keys. */
export const GYM_LISTS = {
  exercises: "exercises",
  muscleGroups: "muscle-groups",
  machines: "machines",
  plans: "plans",
} as const;
export type GymList = (typeof GYM_LISTS)[keyof typeof GYM_LISTS];

export function gymListKey(workspaceId: string, list: GymList) {
  return gymKeys.detail(`${workspaceId}:${list}`);
}

/** Reads keyed by one id or date. */
export const GYM_RECORDS = {
  exercise: "exercise",
  plan: "plan",
  today: "today",
  exerciseHistory: "exercise-history",
  dayHistory: "day-history",
} as const;
export type GymRecord = (typeof GYM_RECORDS)[keyof typeof GYM_RECORDS];

export function gymRecordKey(workspaceId: string, kind: GymRecord, id: string) {
  return gymKeys.detail(`${workspaceId}:${kind}:${id}`);
}
