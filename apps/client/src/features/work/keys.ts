import { createQueryKeyFactory } from "@anbase/query";

export const workKeys = createQueryKeyFactory("work");

export const WORK_READS = {
  areas: "areas",
  projects: "projects",
  milestones: "milestones",
  views: "views",
  tasks: "tasks",
  view: "view",
  task: "task",
  search: "search",
  summary: "summary",
} as const;
export type WorkRead = (typeof WORK_READS)[keyof typeof WORK_READS];

export function workReadKey(workspaceId: string, read: WorkRead, args: unknown = null) {
  return workKeys.list({ workspaceId, read, args });
}
