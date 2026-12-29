import { defineOperationSpec } from "@khizana/host-sdk";
import { MINI_APP_ACCENTS } from "@khizana/shared/host";
import {
  DEFAULT_STATUSES,
  PRIORITIES,
  STATUS_CATEGORIES,
  TASK_GROUP_BYS,
  VIEW_KINDS,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { z } from "zod";
import {
  areaSchema,
  confirmSchema,
  dateSchema,
  idOrNameSchema,
  idSchema,
  labelSchema,
  memberIdSchema,
  nameSchema,
  projectKeySchema,
  statusDraftSchema,
  statusSchema,
  taskFilterSchema,
  taskSortSchema,
  titleSchema,
} from "./model";

const DEFAULT_STATUS_NAMES = DEFAULT_STATUSES.map((status) => status.name).join(", ");
const deleted = z.object({ deleted: z.boolean() });
const position = z.number().int().min(0).max(999);

export const labelNames = z.array(nameSchema).max(WORK_LIMITS.labelsPerTask);

export const starterTaskSchema = z.object({
  title: titleSchema,
  status: nameSchema.optional().describe("A status name; defaults to the project's inbox status."),
  priority: z.enum(PRIORITIES).optional(),
  due: dateSchema.optional(),
  assignee: memberIdSchema.optional(),
  labels: labelNames.optional(),
});

const spaceDraft = z.object({
  name: nameSchema,
  icon: z.emoji("One emoji.").max(64).describe("One emoji.").optional(),
  accent: z.enum(MINI_APP_ACCENTS).optional(),
});

export const spaceView = z.object({ id: z.string(), name: z.string(), rootPageId: z.string() });

export const projectView = z.object({
  id: idSchema,
  key: z.string(),
  name: z.string(),
  area: areaSchema.nullable(),
  statuses: z.array(statusSchema),
  labels: z.array(labelSchema),
  spaces: z.array(spaceView),
  openTasks: z.number().int(),
});
export const milestoneView = z.object({
  id: idSchema,
  project: z.string(),
  name: z.string(),
  due: dateSchema.nullable(),
  done: z.number().int(),
  total: z.number().int(),
  completed: z.boolean(),
});
export const savedView = z.object({
  id: idSchema,
  name: z.string(),
  kind: z.enum(VIEW_KINDS),
  filter: taskFilterSchema,
  sort: taskSortSchema,
  groupBy: z.enum(TASK_GROUP_BYS).nullable(),
});

export const listAreasSpec = defineOperationSpec({
  id: "list_areas",
  title: "List areas",
  description: "Lists the areas that group projects.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ areas: z.array(areaSchema) }),
  http: { method: "GET", path: "/areas" },
});

export const createAreaSpec = defineOperationSpec({
  id: "create_area",
  title: "Create an area",
  description: "Creates an area, an optional group of projects. Names are unique.",
  access: "write",
  destructive: false,
  input: z.object({ name: nameSchema }),
  output: z.object({ area: areaSchema }),
  http: { method: "POST", path: "/areas" },
});

export const updateAreaSpec = defineOperationSpec({
  id: "update_area",
  title: "Rename an area",
  description: "Renames an area given by id or name.",
  access: "write",
  destructive: false,
  input: z.object({ area: idOrNameSchema, name: nameSchema }),
  output: z.object({ area: areaSchema }),
  http: { method: "PATCH", path: "/areas/:area" },
});

export const deleteAreaSpec = defineOperationSpec({
  id: "delete_area",
  title: "Delete an area",
  description: "Deletes an area; its projects stay, without an area.",
  access: "write",
  destructive: true,
  input: z.object({ area: idOrNameSchema, confirm: confirmSchema }),
  output: deleted,
  http: { method: "DELETE", path: "/areas/:area" },
});

export const listProjectsSpec = defineOperationSpec({
  id: "list_projects",
  title: "List projects",
  description:
    "Lists projects with their key, area, statuses, labels, open task count and spaces. Each space has an id, a name and a rootPageId: read and write its pages with the page tools.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ projects: z.array(projectView) }),
  http: { method: "GET", path: "/projects" },
});

export const createProjectSpec = defineOperationSpec({
  id: "create_project",
  title: "Create a project",
  description: `Creates a project with a unique key such as PRS; its tasks are PRS-1, PRS-2 and so on. The key never changes. Without statuses it gets one per category (${DEFAULT_STATUS_NAMES}); they can be renamed, remapped, reordered or deleted later. One call can set up the whole project: \`spaces\` creates named page spaces (for example Tech or Sales), each a tree of pages with a root page, and \`tasks\` creates starter tasks. The answer has the project, each space's id, name and rootPageId, and the task keys in order. Write pages into a space with the page tools, using its rootPageId or space id. Nothing is stored if a task is invalid.`,
  access: "write",
  destructive: false,
  input: z.object({
    key: projectKeySchema,
    name: nameSchema,
    area: idOrNameSchema.optional().describe("An area id or name."),
    statuses: z
      .array(statusDraftSchema)
      .max(WORK_LIMITS.statusesPerProject)
      .optional()
      .describe("The project's statuses in board order, used exactly as given."),
    spaces: z.array(spaceDraft).max(WORK_LIMITS.spacesPerProject).optional(),
    tasks: z.array(starterTaskSchema).max(WORK_LIMITS.tasksPerCall).optional(),
  }),
  output: z.object({ project: projectView, keys: z.array(z.string()) }),
  http: { method: "POST", path: "/projects" },
});

export const updateProjectSpec = defineOperationSpec({
  id: "update_project",
  title: "Update a project",
  description: "Renames a project or moves it to another area; area null removes it from its area.",
  access: "write",
  destructive: false,
  input: z.object({
    project: idOrNameSchema.describe("A project key or id."),
    name: nameSchema.optional(),
    area: idOrNameSchema.nullable().optional(),
  }),
  output: z.object({ project: projectView }),
  http: { method: "PATCH", path: "/projects/:project" },
});

export const deleteProjectSpec = defineOperationSpec({
  id: "delete_project",
  title: "Delete a project",
  description:
    "Deletes a project with all its tasks and milestones. Links to them show as deleted. Its spaces move to the trash with all their pages; restoring a space's root page brings it back. Cannot be undone for tasks.",
  access: "write",
  destructive: true,
  input: z.object({
    project: idOrNameSchema.describe("A project key or id."),
    confirm: confirmSchema,
  }),
  output: z.object({
    deleted: z.boolean(),
    tasksDeleted: z.number().int(),
    spacesTrashed: z.number().int(),
  }),
  http: { method: "DELETE", path: "/projects/:project" },
});

const projectRef = idOrNameSchema.describe("A project key or id.");

export const addProjectSpaceSpec = defineOperationSpec({
  id: "add_project_space",
  title: "Add a space to a project",
  description:
    "Creates a page space for a project, such as Tech or Sales: a tree of pages with a root page. The answer has the space's id, name and rootPageId; write its pages with the page tools.",
  access: "write",
  destructive: false,
  input: spaceDraft.extend({ project: projectRef }),
  output: z.object({ space: spaceView }),
  http: { method: "POST", path: "/project_spaces" },
});

export const removeProjectSpaceSpec = defineOperationSpec({
  id: "remove_project_space",
  title: "Remove a space from a project",
  description:
    "Removes a space from a project and moves all its pages to the trash; restoring the space's root page brings it back. Destructive.",
  access: "write",
  destructive: true,
  input: z.object({
    project: projectRef,
    space: z.string().describe("A space id of the project."),
    confirm: confirmSchema,
  }),
  output: z.object({ removed: z.boolean() }),
  http: { method: "DELETE", path: "/project_spaces" },
});

export const createStatusSpec = defineOperationSpec({
  id: "create_status",
  title: "Create a status",
  description:
    "Adds a status to a project, named freely and mapped to one category. Captured tasks land in the first backlog status, else the first todo status.",
  access: "write",
  destructive: false,
  input: z.object({
    project: projectRef,
    name: nameSchema,
    category: z.enum(STATUS_CATEGORIES),
    position: position.optional().describe("Order on the board; defaults to last."),
  }),
  output: z.object({ project: projectView }),
  http: { method: "POST", path: "/statuses" },
});

export const updateStatusSpec = defineOperationSpec({
  id: "update_status",
  title: "Update a status",
  description: "Renames a status, changes its category or moves it on the board.",
  access: "write",
  destructive: false,
  input: z.object({
    project: projectRef,
    status: idOrNameSchema,
    name: nameSchema.optional(),
    category: z.enum(STATUS_CATEGORIES).optional(),
    position: position.optional(),
  }),
  output: z.object({ project: projectView }),
  http: { method: "PATCH", path: "/statuses/:status" },
});

export const deleteStatusSpec = defineOperationSpec({
  id: "delete_status",
  title: "Delete a status",
  description: "Deletes a status no task uses. Move its tasks to another status first.",
  access: "write",
  destructive: true,
  input: z.object({ project: projectRef, status: idOrNameSchema, confirm: confirmSchema }),
  output: z.object({ project: projectView }),
  http: { method: "DELETE", path: "/statuses/:status" },
});

export const createLabelSpec = defineOperationSpec({
  id: "create_label",
  title: "Create a label",
  description: "Adds a label to a project. Names are unique within the project.",
  access: "write",
  destructive: false,
  input: z.object({ project: projectRef, name: nameSchema }),
  output: z.object({ project: projectView }),
  http: { method: "POST", path: "/labels" },
});

export const updateLabelSpec = defineOperationSpec({
  id: "update_label",
  title: "Rename a label",
  description: "Renames a label of a project.",
  access: "write",
  destructive: false,
  input: z.object({ project: projectRef, label: idOrNameSchema, name: nameSchema }),
  output: z.object({ project: projectView }),
  http: { method: "PATCH", path: "/labels/:label" },
});

export const deleteLabelSpec = defineOperationSpec({
  id: "delete_label",
  title: "Delete a label",
  description: "Deletes a label and takes it off every task that has it. Cannot be undone.",
  access: "write",
  destructive: true,
  input: z.object({ project: projectRef, label: idOrNameSchema, confirm: confirmSchema }),
  output: z.object({ project: projectView }),
  http: { method: "DELETE", path: "/labels/:label" },
});

export const listMilestonesSpec = defineOperationSpec({
  id: "list_milestones",
  title: "List milestones",
  description: "Lists milestones with progress (done of total, canceled tasks left out).",
  access: "read",
  destructive: false,
  input: z.object({ project: projectRef.optional() }),
  output: z.object({ milestones: z.array(milestoneView) }),
  http: { method: "GET", path: "/milestones" },
});

export const createMilestoneSpec = defineOperationSpec({
  id: "create_milestone",
  title: "Create a milestone",
  description: "Adds a dated bucket of tasks to a project. Names are unique within the project.",
  access: "write",
  destructive: false,
  input: z.object({ project: projectRef, name: nameSchema, due: dateSchema.optional() }),
  output: z.object({ milestone: milestoneView }),
  http: { method: "POST", path: "/milestones" },
});

export const updateMilestoneSpec = defineOperationSpec({
  id: "update_milestone",
  title: "Update a milestone",
  description: "Renames a milestone or changes its date; due null clears it.",
  access: "write",
  destructive: false,
  input: z.object({
    project: projectRef,
    milestone: idOrNameSchema,
    name: nameSchema.optional(),
    due: dateSchema.nullable().optional(),
  }),
  output: z.object({ milestone: milestoneView }),
  http: { method: "PATCH", path: "/milestones/:milestone" },
});

export const deleteMilestoneSpec = defineOperationSpec({
  id: "delete_milestone",
  title: "Delete a milestone",
  description: "Deletes a milestone; its tasks stay, without a milestone.",
  access: "write",
  destructive: true,
  input: z.object({ project: projectRef, milestone: idOrNameSchema, confirm: confirmSchema }),
  output: deleted,
  http: { method: "DELETE", path: "/milestones/:milestone" },
});

export const listViewsSpec = defineOperationSpec({
  id: "list_views",
  title: "List saved views",
  description:
    "Lists saved views: a filter, a sort and a grouping shown as a list, board or calendar.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ views: z.array(savedView) }),
  http: { method: "GET", path: "/views" },
});

export const createViewSpec = defineOperationSpec({
  id: "create_view",
  title: "Create a saved view",
  description: "Saves a filter, sort and grouping under a unique name.",
  access: "write",
  destructive: false,
  input: z.object({
    name: nameSchema,
    kind: z.enum(VIEW_KINDS),
    filter: taskFilterSchema.default({}),
    sort: taskSortSchema.optional(),
    groupBy: z.enum(TASK_GROUP_BYS).nullable().default(null),
  }),
  output: z.object({ view: savedView }),
  http: { method: "POST", path: "/views" },
});

export const updateViewSpec = defineOperationSpec({
  id: "update_view",
  title: "Update a saved view",
  description: "Changes a saved view; fields left out stay as they are.",
  access: "write",
  destructive: false,
  input: z.object({
    view: idOrNameSchema,
    name: nameSchema.optional(),
    kind: z.enum(VIEW_KINDS).optional(),
    filter: taskFilterSchema.optional(),
    sort: taskSortSchema.optional(),
    groupBy: z.enum(TASK_GROUP_BYS).nullable().optional(),
  }),
  output: z.object({ view: savedView }),
  http: { method: "PATCH", path: "/views/:view" },
});

export const deleteViewSpec = defineOperationSpec({
  id: "delete_view",
  title: "Delete a saved view",
  description: "Deletes a saved view. Tasks are not touched.",
  access: "write",
  destructive: true,
  input: z.object({ view: idOrNameSchema, confirm: confirmSchema }),
  output: deleted,
  http: { method: "DELETE", path: "/views/:view" },
});
