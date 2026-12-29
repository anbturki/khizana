import type { HostPermission } from "@khizana/host-sdk";
import type { AppLinkKind } from "@khizana/shared/host";
import {
  ASSIGNEE_ME,
  PRIORITIES,
  PROJECT_KEY_PATTERN,
  SORT_DIRECTION,
  SORT_DIRECTIONS,
  STATUS_CATEGORIES,
  TASK_GROUP_BYS,
  TASK_KEY_PATTERN,
  TASK_LINK_KINDS,
  TASK_SORT_FIELD,
  TASK_SORT_FIELDS,
  VIEW_KINDS,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { z } from "zod";

export const WORK_APP_ID = "work";

export const COLLECTIONS = {
  areas: "areas",
  projects: "projects",
  projectKeys: "project_keys",
  milestones: "milestones",
  views: "views",
  tasks: "tasks",
} as const;

export const WORK_PERMISSION = {
  records: "records.write",
  search: "search.write",
  referencesRead: "references.read",
  referencesWrite: "references.write",
  events: "events.publish",
  spacesWrite: "spaces.write",
} as const satisfies Record<string, HostPermission>;

export const WORK_EVENTS = {
  taskCreated: "work.task.created",
  taskUpdated: "work.task.updated",
  taskCompleted: "work.task.completed",
  milestoneCompleted: "work.milestone.completed",
} as const;

/** Task fields a history entry names when a change comes from outside a task patch. */
export const TASK_HISTORY_FIELD = {
  status: "status",
  labels: "labels",
  milestone: "milestone",
} as const;

export const AUDIT_VERBS = {
  created: "created",
  updated: "updated",
  deleted: "deleted",
  linked: "linked",
  unlinked: "unlinked",
  imported: "imported",
} as const;

/** Audit targets; `task`, `milestone` and `project` are also the app's resource kinds. */
export const AUDIT_KINDS = {
  area: "area",
  project: "project",
  status: "status",
  label: "label",
  milestone: "milestone",
  view: "view",
  task: "task",
  data: "data",
} as const;

/** Links a task to the Page that holds its long description. */
export const BODY_LINK_KIND = "work.body" satisfies AppLinkKind;

export const ID_LENGTH = 16;
const MEMBER_ID_MAX = 128;
const PAGE_ID_MAX = 128;

export const idSchema = z.string().regex(/^[a-f0-9]{16}$/);
export const dateSchema = z.iso.date();
export const nameSchema = z.string().trim().min(1).max(WORK_LIMITS.nameMax);
export const titleSchema = z.string().trim().min(1).max(WORK_LIMITS.titleMax);
export const memberIdSchema = z.string().min(1).max(MEMBER_ID_MAX);
export const pageIdSchema = z.string().min(1).max(PAGE_ID_MAX);
export const projectKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(PROJECT_KEY_PATTERN)
  .describe("A project key: 2 to 10 capital letters or digits, starting with a letter, as PRS.");
export const taskKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(TASK_KEY_PATTERN)
  .describe("A task key, as PRS-12.");
export const confirmSchema = z.literal(true);
/** An id, or a name matched without regard to case. */
export const idOrNameSchema = nameSchema;

const filterValues = <T extends z.ZodType>(item: T) =>
  z.array(item).min(1).max(WORK_LIMITS.filterValuesMax).optional();

/** The one structured filter behind list_tasks, summarize and saved views. Values in a field match any; fields match all. */
export const taskFilterSchema = z.object({
  project: filterValues(projectKeySchema),
  category: filterValues(z.enum(STATUS_CATEGORIES)),
  status: filterValues(nameSchema).describe("Status names."),
  priority: filterValues(z.enum(PRIORITIES)),
  assignee: filterValues(memberIdSchema).describe(`Member ids; "${ASSIGNEE_ME}" is the caller.`),
  label: filterValues(nameSchema).describe("Label names; a task with any of them matches."),
  milestone: filterValues(nameSchema).describe("Milestone names."),
  parent: taskKeySchema.optional().describe("Only the subtasks of this task."),
  dueFrom: dateSchema.optional(),
  dueTo: dateSchema.optional(),
  text: z.string().trim().min(1).max(WORK_LIMITS.textQueryMax).optional(),
});
export type TaskFilter = z.output<typeof taskFilterSchema>;

export const taskSortSchema = z.object({
  field: z.enum(TASK_SORT_FIELDS),
  direction: z.enum(SORT_DIRECTIONS),
});
export type TaskSort = z.output<typeof taskSortSchema>;
export const DEFAULT_SORT: TaskSort = { field: TASK_SORT_FIELD.key, direction: SORT_DIRECTION.asc };

export const areaSchema = z.object({ id: idSchema, name: nameSchema });
export type Area = z.infer<typeof areaSchema>;

export const statusSchema = z.object({
  id: idSchema,
  name: nameSchema,
  category: z.enum(STATUS_CATEGORIES),
  position: z.number().int().min(0),
});
export type Status = z.infer<typeof statusSchema>;
export const statusDraftSchema = z.strictObject({
  name: nameSchema,
  category: z.enum(STATUS_CATEGORIES),
});
export type StatusDraft = z.infer<typeof statusDraftSchema>;

export const labelSchema = z.object({ id: idSchema, name: nameSchema });
export type Label = z.infer<typeof labelSchema>;

export const projectSchema = z.object({
  id: idSchema,
  key: z.string().regex(PROJECT_KEY_PATTERN),
  name: nameSchema,
  areaId: idSchema.nullable(),
  nextNumber: z.number().int().min(1),
  statuses: z.array(statusSchema).max(WORK_LIMITS.statusesPerProject),
  labels: z.array(labelSchema).max(WORK_LIMITS.labelsPerProject),
  spaceIds: z.array(z.string()).max(WORK_LIMITS.spacesPerProject).default([]),
  createdAt: z.string(),
});
export type Project = z.infer<typeof projectSchema>;

/** Holds a project key, so two creates of one key cannot both succeed. */
export const projectKeyClaimSchema = z.object({
  key: z.string().regex(PROJECT_KEY_PATTERN),
  projectId: idSchema,
});
export type ProjectKeyClaim = z.infer<typeof projectKeyClaimSchema>;

export const milestoneSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  name: nameSchema,
  due: dateSchema.nullable(),
  completedAt: z.string().nullable(),
});
export type Milestone = z.infer<typeof milestoneSchema>;

export const viewSchema = z.object({
  id: idSchema,
  name: nameSchema,
  kind: z.enum(VIEW_KINDS),
  filter: taskFilterSchema,
  sort: taskSortSchema,
  groupBy: z.enum(TASK_GROUP_BYS).nullable(),
});
export type View = z.infer<typeof viewSchema>;

export const taskLinkSchema = z.object({
  kind: z.enum(TASK_LINK_KINDS),
  key: z.string().regex(TASK_KEY_PATTERN),
});
export type TaskLink = z.infer<typeof taskLinkSchema>;

export const historyEntrySchema = z.object({
  at: z.string(),
  by: z.string(),
  fields: z.array(z.string()),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

/** The record id is the key: a task keeps its key for life, also when it moves to another project. */
export const taskSchema = z.object({
  key: z.string().regex(TASK_KEY_PATTERN),
  projectId: idSchema,
  title: titleSchema,
  statusId: idSchema,
  priority: z.enum(PRIORITIES),
  due: dateSchema.nullable(),
  assignee: memberIdSchema.nullable(),
  owner: memberIdSchema,
  parent: z.string().regex(TASK_KEY_PATTERN).nullable(),
  links: z.array(taskLinkSchema).max(WORK_LIMITS.linksPerTask),
  labelIds: z.array(idSchema).max(WORK_LIMITS.labelsPerTask),
  milestoneId: idSchema.nullable(),
  bodyPageId: pageIdSchema.nullable(),
  bodyLinkId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
  history: z.array(historyEntrySchema).max(WORK_LIMITS.historyPerTask),
});
export type Task = z.infer<typeof taskSchema>;

export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function sameName(a: string, b: string): boolean {
  return nameKey(a) === nameKey(b);
}

export function taskKey(projectKey: string, number: number): string {
  return `${projectKey}-${number}`;
}

export function splitTaskKey(key: string): { readonly project: string; readonly number: number } {
  const dash = key.lastIndexOf("-");
  return { project: key.slice(0, dash), number: Number(key.slice(dash + 1)) };
}

export function compareKeys(a: string, b: string): number {
  const left = splitTaskKey(a);
  const right = splitTaskKey(b);
  return left.project.localeCompare(right.project) || left.number - right.number;
}

export const workSettingsSchema = z.object({
  captureProject: projectKeySchema
    .nullable()
    .default(null)
    .describe("The project /task and capture_task use when none is named."),
});
