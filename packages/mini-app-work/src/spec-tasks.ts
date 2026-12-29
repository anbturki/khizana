import { defineOperationSpec } from "@khizana/host-sdk";
import {
  DEFAULT_TASK_FIELDS,
  PRIORITIES,
  STATUS_CATEGORIES,
  TASK_FIELDS,
  TASK_GROUP_BYS,
  TASK_INCLUDES,
  TASK_LINK_KINDS,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { z } from "zod";
import {
  confirmSchema,
  dateSchema,
  historyEntrySchema,
  idOrNameSchema,
  memberIdSchema,
  nameSchema,
  pageIdSchema,
  projectKeySchema,
  taskFilterSchema,
  taskKeySchema,
  taskSortSchema,
  titleSchema,
} from "./model";
import { labelNames, savedView, starterTaskSchema } from "./spec-structure";

/** A query string carries one value as text and several as a repeated key. */
const oneOrMany = <T extends z.ZodType>(item: T, max: number) =>
  z.union([z.array(item).min(1).max(max), item]);
const cursor = z.string().max(16).optional().describe("The next value of the previous page.");
const limit = z.coerce
  .number()
  .int()
  .min(1)
  .max(WORK_LIMITS.listMax)
  .default(WORK_LIMITS.listDefault);
const fields = oneOrMany(z.enum(TASK_FIELDS), TASK_FIELDS.length).describe(
  `Columns of each row. Defaults to ${DEFAULT_TASK_FIELDS.join(", ")}.`,
);
const keys = z.array(taskKeySchema).min(1).max(WORK_LIMITS.tasksPerCall);

export const cellSchema = z.union([z.string(), z.array(z.string()), z.null()]);
export const taskRows = z.object({
  columns: z.array(z.enum(TASK_FIELDS)),
  rows: z.array(z.array(cellSchema)),
  total: z.number().int(),
  next: z.string().nullable(),
});

const taskDetail = z.object({
  key: z.string(),
  title: z.string(),
  project: z.string(),
  status: z.string(),
  category: z.enum(STATUS_CATEGORIES),
  priority: z.enum(PRIORITIES),
  due: dateSchema.nullable(),
  assignee: z.string().nullable(),
  owner: z.string(),
  parent: z.string().nullable(),
  labels: z.array(z.string()),
  milestone: z.string().nullable(),
  bodyPage: z.string().nullable(),
  created: z.string(),
  updated: z.string(),
  completed: z.string().nullable(),
});
const taskLinksView = z.object({
  blockedBy: z.array(z.string()),
  blocks: z.array(z.string()),
  relates: z.array(z.string()),
});
const subtaskView = z.object({ key: z.string(), title: z.string(), status: z.string() });
const bodyView = z.object({ pageId: z.string(), uri: z.string(), title: z.string().nullable() });

export const listTasksSpec = defineOperationSpec({
  id: "list_tasks",
  title: "List tasks",
  description: `Lists tasks matching a filter as compact rows: \`columns\` names each position of a row. Default columns are ${DEFAULT_TASK_FIELDS.join(", ")}; ask for others with \`fields\`. Pages of \`limit\` (${WORK_LIMITS.listDefault}); pass \`next\` back as \`cursor\`.`,
  access: "read",
  destructive: false,
  input: z.object({
    filter: taskFilterSchema.default({}),
    fields: fields.optional(),
    sort: taskSortSchema.optional(),
    limit,
    cursor,
  }),
  output: taskRows,
  http: { method: "POST", path: "/task_queries" },
});

export const getTaskSpec = defineOperationSpec({
  id: "get_task",
  title: "Get a task",
  description:
    "Returns one task's fields by key. Opt in to more with `include`: body (its page), links, subtasks, history.",
  access: "read",
  destructive: false,
  input: z.object({
    key: taskKeySchema,
    include: oneOrMany(z.enum(TASK_INCLUDES), TASK_INCLUDES.length).optional(),
  }),
  output: z.object({
    task: taskDetail,
    body: bodyView.nullable().optional(),
    links: taskLinksView.optional(),
    subtasks: z.array(subtaskView).optional(),
    history: z.array(historyEntrySchema).optional(),
  }),
  http: { method: "GET", path: "/tasks/:key" },
});

export const searchSpec = defineOperationSpec({
  id: "search_tasks",
  title: "Search tasks",
  description:
    "Finds tasks by words in their key or title, best match first. Never returns bodies.",
  access: "read",
  destructive: false,
  input: z.object({
    text: z.string().trim().min(1).max(WORK_LIMITS.textQueryMax),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(WORK_LIMITS.searchMax)
      .default(WORK_LIMITS.searchDefault),
  }),
  output: z.object({
    hits: z.array(z.object({ key: z.string(), title: z.string(), snippet: z.string() })),
  }),
  http: { method: "GET", path: "/search" },
});

export const summarizeSpec = defineOperationSpec({
  id: "summarize_tasks",
  title: "Summarize tasks",
  description:
    "Counts tasks matching a filter, grouped by status, category, priority, assignee, label, milestone or project. Returns [group, count] pairs, never rows; a null group is none.",
  access: "read",
  destructive: false,
  input: z.object({ filter: taskFilterSchema.default({}), by: z.enum(TASK_GROUP_BYS) }),
  output: z.object({
    by: z.enum(TASK_GROUP_BYS),
    total: z.number().int(),
    groups: z.array(z.tuple([z.string().nullable(), z.number().int()])),
  }),
  http: { method: "POST", path: "/task_summaries" },
});

export const runViewSpec = defineOperationSpec({
  id: "run_view",
  title: "Run a saved view",
  description:
    "Lists the tasks of a saved view, by id or name, as compact rows in the view's order. The column the view groups by is always included.",
  access: "read",
  destructive: false,
  input: z.object({ view: idOrNameSchema, fields: fields.optional(), limit, cursor }),
  output: taskRows.extend({ view: savedView }),
  http: { method: "GET", path: "/views/:view/tasks" },
});

export const myTasksSpec = defineOperationSpec({
  id: "my_tasks",
  title: "My open tasks",
  description:
    "The caller's open tasks: assigned to them, or owned by them with no assignee. Soonest due first.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({
    items: z.array(z.object({ title: z.string(), subtitle: z.string() })),
    count: z.number().int(),
  }),
  http: { method: "GET", path: "/my_tasks" },
  telegram: { command: "tasks", description: "list your open tasks" },
});

const newTask = starterTaskSchema.extend({
  project: projectKeySchema,
  parent: taskKeySchema.optional(),
  milestone: nameSchema.optional(),
});

export const createTasksSpec = defineOperationSpec({
  id: "create_tasks",
  title: "Create tasks",
  description:
    'Creates one or more tasks in one call and answers their keys. Every task is checked first; nothing is stored if one is invalid. Tasks are then stored one by one: if storing fails part-way, the tasks already stored stay and are recorded in the activity log. Status, labels and milestone are names in the task\'s project. Assignee "me" is the caller; any other assignee must be a member of the workspace.',
  access: "write",
  destructive: false,
  input: z.object({ tasks: z.array(newTask).min(1).max(WORK_LIMITS.tasksPerCall) }),
  output: z.object({ keys: z.array(z.string()) }),
  http: { method: "POST", path: "/tasks" },
});

const taskPatch = z.object({
  title: titleSchema.optional(),
  status: nameSchema.optional(),
  priority: z.enum(PRIORITIES).optional(),
  due: dateSchema.nullable().optional(),
  assignee: memberIdSchema.nullable().optional(),
  project: projectKeySchema
    .optional()
    .describe("Moves the tasks to this project. They keep their keys."),
  parent: taskKeySchema.nullable().optional(),
  labels: labelNames.optional().describe("Replaces the labels."),
  addLabels: labelNames.optional(),
  removeLabels: labelNames.optional(),
  milestone: nameSchema.nullable().optional(),
  bodyPage: pageIdSchema
    .nullable()
    .optional()
    .describe("A page id to attach as the task's description; null detaches it."),
});

export const updateTasksSpec = defineOperationSpec({
  id: "update_tasks",
  title: "Update tasks",
  description:
    'Applies one patch to every task in `keys`. Every task is checked first; nothing is stored if one is invalid. Tasks are then saved one by one: if saving fails part-way, the tasks already saved keep the change and are recorded in the activity log. Fields left out stay as they are; null clears a field. Assignee "me" is the caller; any other assignee must be a member of the workspace.',
  access: "write",
  destructive: false,
  input: z.object({ keys, patch: taskPatch }),
  output: z.object({ keys: z.array(z.string()), changed: z.number().int() }),
  http: { method: "PATCH", path: "/tasks" },
});

export const deleteTasksSpec = defineOperationSpec({
  id: "delete_tasks",
  title: "Delete tasks",
  description:
    "Deletes tasks by key. Their subtasks stay, without a parent; links to them are removed. Cannot be undone.",
  access: "write",
  destructive: true,
  input: z.object({ keys, confirm: confirmSchema }),
  output: z.object({ deleted: z.number().int() }),
  http: { method: "DELETE", path: "/tasks" },
});

export const captureTaskSpec = defineOperationSpec({
  id: "capture_task",
  title: "Capture a task",
  description:
    "Adds a task by title to a project's inbox: its first backlog status, else its first todo status. The project defaults to the workspace's capture project, else the oldest project.",
  access: "write",
  destructive: false,
  input: z.object({ title: titleSchema, project: projectKeySchema.optional() }),
  output: z.object({ key: z.string(), project: z.string(), status: z.string() }),
  http: { method: "POST", path: "/captured_tasks" },
  telegram: { command: "task", description: "capture a task: /task <title>" },
});

const linkInput = z.object({
  key: taskKeySchema,
  kind: z.enum(TASK_LINK_KINDS),
  target: taskKeySchema,
});
const linkOutput = z.object({ key: z.string(), links: taskLinksView });

export const linkTasksSpec = defineOperationSpec({
  id: "link_tasks",
  title: "Link two tasks",
  description:
    "Links a task to another: blocked-by (the task waits for the target) or relates. A blocked-by loop is refused.",
  access: "write",
  destructive: false,
  input: linkInput,
  output: linkOutput,
  http: { method: "POST", path: "/task_links" },
});

export const unlinkTasksSpec = defineOperationSpec({
  id: "unlink_tasks",
  title: "Unlink two tasks",
  description: "Removes a link between two tasks.",
  access: "write",
  destructive: false,
  input: linkInput,
  output: linkOutput,
  http: { method: "DELETE", path: "/task_links" },
});
