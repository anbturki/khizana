import { defineOperationSpec } from "@khizana/host-sdk";
import {
  PRIORITIES,
  TASK_GROUP_BYS,
  TASK_LINK_KINDS,
  VIEW_KINDS,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { z } from "zod";
import {
  dateSchema,
  memberIdSchema,
  nameSchema,
  projectKeySchema,
  statusDraftSchema,
  taskFilterSchema,
  taskKeySchema,
  taskSortSchema,
  titleSchema,
} from "./model";

export const TRANSFER_TYPES = ["area", "project", "milestone", "view", "task"] as const;
export type TransferType = (typeof TRANSFER_TYPES)[number];
export const TRANSFER_TYPE = {
  area: "area",
  project: "project",
  milestone: "milestone",
  view: "view",
  task: "task",
} as const satisfies Record<TransferType, TransferType>;

export const areaItemSchema = z.strictObject({
  type: z.literal(TRANSFER_TYPE.area),
  name: nameSchema,
});

export const projectItemSchema = z.strictObject({
  type: z.literal(TRANSFER_TYPE.project),
  key: projectKeySchema,
  name: nameSchema,
  area: nameSchema.nullable().default(null),
  statuses: z.array(statusDraftSchema).max(WORK_LIMITS.statusesPerProject).default([]),
  labels: z.array(nameSchema).max(WORK_LIMITS.labelsPerProject).default([]),
});

export const milestoneItemSchema = z.strictObject({
  type: z.literal(TRANSFER_TYPE.milestone),
  project: projectKeySchema,
  name: nameSchema,
  due: dateSchema.nullable().default(null),
});

export const viewItemSchema = z.strictObject({
  type: z.literal(TRANSFER_TYPE.view),
  name: nameSchema,
  kind: z.enum(VIEW_KINDS),
  filter: taskFilterSchema,
  sort: taskSortSchema,
  groupBy: z.enum(TASK_GROUP_BYS).nullable(),
});

export const taskItemSchema = z.strictObject({
  type: z.literal(TRANSFER_TYPE.task),
  key: taskKeySchema,
  project: projectKeySchema,
  title: titleSchema,
  status: nameSchema,
  priority: z.enum(PRIORITIES),
  due: dateSchema.nullable().default(null),
  assignee: memberIdSchema.nullable().default(null),
  owner: memberIdSchema,
  parent: taskKeySchema.nullable().default(null),
  labels: z.array(nameSchema).max(WORK_LIMITS.labelsPerTask).default([]),
  milestone: nameSchema.nullable().default(null),
  links: z
    .array(z.strictObject({ kind: z.enum(TASK_LINK_KINDS), key: taskKeySchema }))
    .max(WORK_LIMITS.linksPerTask)
    .default([]),
});

export const workItemSchema = z.discriminatedUnion("type", [
  areaItemSchema,
  projectItemSchema,
  milestoneItemSchema,
  viewItemSchema,
  taskItemSchema,
]);
export type WorkItem = z.output<typeof workItemSchema>;
export type AreaItem = z.output<typeof areaItemSchema>;
export type ProjectItem = z.output<typeof projectItemSchema>;
export type MilestoneItem = z.output<typeof milestoneItemSchema>;
export type ViewItem = z.output<typeof viewItemSchema>;
export type TaskItem = z.output<typeof taskItemSchema>;

export const importWorkSpec = defineOperationSpec({
  id: "import_work",
  title: "Import work",
  description:
    "Adds or updates areas, projects with their statuses and labels, milestones, views and tasks from a file, matched by name or key. Tasks keep their keys and the caller owns the tasks it adds. Nothing is removed. Every item is checked first; nothing is stored if one is invalid. Records are then stored one by one: if storing fails part-way, what was already stored stays and is recorded in the activity log.",
  access: "write",
  destructive: false,
  input: z.object({ items: z.array(workItemSchema).max(WORK_LIMITS.importMaxItems) }),
  output: z.object({
    created: z.number().int(),
    updated: z.number().int(),
    unchanged: z.number().int(),
  }),
  http: { method: "POST", path: "/imports/work" },
});

export const exportWorkSpec = defineOperationSpec({
  id: "export_work",
  title: "Export work",
  description:
    "Returns every area, project, milestone, view and task in a form import_work accepts.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ items: z.array(workItemSchema) }),
  http: { method: "GET", path: "/exports/work" },
});
