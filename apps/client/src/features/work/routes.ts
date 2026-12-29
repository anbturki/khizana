import { WORK_APP_ID } from "@khizana/mini-app-work";
import { WORK_RESOURCE_KIND, type WorkResourceKind } from "@khizana/shared/work";
import { appPagePath } from "@/lib/routes";

/** The Work app's home: tasks, projects and saved views. */
export function workBasePath(slug: string): string {
  return appPagePath(slug, WORK_APP_ID);
}

/** One task, project or milestone page, at the path the app's reference cards link to. */
export function workResourcePath(slug: string, kind: WorkResourceKind, id: string): string {
  return `${workBasePath(slug)}/${kind}s/${encodeURIComponent(id)}`;
}

export const taskPath = (slug: string, key: string) =>
  workResourcePath(slug, WORK_RESOURCE_KIND.task, key);
export const projectPath = (slug: string, id: string) =>
  workResourcePath(slug, WORK_RESOURCE_KIND.project, id);
export const milestonePath = (slug: string, id: string) =>
  workResourcePath(slug, WORK_RESOURCE_KIND.milestone, id);

/** The first path segment under Work for each kind of page. */
export const WORK_SEGMENT = {
  tasks: "tasks",
  projects: "projects",
  milestones: "milestones",
} as const;

export const WORK_ROUTE = {
  home: "home",
  task: "task",
  project: "project",
  milestone: "milestone",
} as const;

/** Which Work page a route file renders, with the id its path carries. */
export type WorkRoute =
  | { readonly kind: typeof WORK_ROUTE.home }
  | { readonly kind: typeof WORK_ROUTE.task; readonly key: string }
  | { readonly kind: typeof WORK_ROUTE.project; readonly id: string }
  | { readonly kind: typeof WORK_ROUTE.milestone; readonly id: string };
