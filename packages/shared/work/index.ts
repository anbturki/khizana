export const STATUS_CATEGORIES = ["backlog", "todo", "active", "done", "canceled"] as const;
export type StatusCategory = (typeof STATUS_CATEGORIES)[number];
export const STATUS_CATEGORY = {
  backlog: "backlog",
  todo: "todo",
  active: "active",
  done: "done",
  canceled: "canceled",
} as const satisfies Record<StatusCategory, StatusCategory>;
/** Where a captured task lands, in this order of preference. */
export const INBOX_STATUS_CATEGORIES = [
  STATUS_CATEGORY.backlog,
  STATUS_CATEGORY.todo,
] as const satisfies readonly StatusCategory[];
export const CLOSED_STATUS_CATEGORIES = [
  STATUS_CATEGORY.done,
  STATUS_CATEGORY.canceled,
] as const satisfies readonly StatusCategory[];
/** The name a new project's status gets when its creator names none, one per category. */
export const DEFAULT_STATUS_NAME = {
  backlog: "Backlog",
  todo: "To do",
  active: "In progress",
  done: "Done",
  canceled: "Canceled",
} as const satisfies Record<StatusCategory, string>;
export const DEFAULT_STATUSES = STATUS_CATEGORIES.map((category) => ({
  name: DEFAULT_STATUS_NAME[category],
  category,
}));

export const VIEW_KINDS = ["list", "board", "calendar"] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];
export const VIEW_KIND = {
  list: "list",
  board: "board",
  calendar: "calendar",
} as const satisfies Record<ViewKind, ViewKind>;

export const PRIORITIES = ["none", "low", "medium", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const DEFAULT_PRIORITY: Priority = "none";

export const TASK_LINK_KINDS = ["blocked-by", "relates"] as const;
export type TaskLinkKind = (typeof TASK_LINK_KINDS)[number];
export const TASK_LINK_KIND = {
  blockedBy: "blocked-by",
  relates: "relates",
} as const satisfies Record<string, TaskLinkKind>;

export const TASK_GROUP_BYS = [
  "status",
  "category",
  "priority",
  "assignee",
  "label",
  "milestone",
  "project",
] as const;
export type TaskGroupBy = (typeof TASK_GROUP_BYS)[number];
export const TASK_GROUP_BY = {
  status: "status",
  category: "category",
  priority: "priority",
  assignee: "assignee",
  label: "label",
  milestone: "milestone",
  project: "project",
} as const satisfies Record<TaskGroupBy, TaskGroupBy>;

export const TASK_SORT_FIELDS = ["key", "title", "priority", "due", "created", "updated"] as const;
export type TaskSortField = (typeof TASK_SORT_FIELDS)[number];
export const TASK_SORT_FIELD = {
  key: "key",
  title: "title",
  priority: "priority",
  due: "due",
  created: "created",
  updated: "updated",
} as const satisfies Record<TaskSortField, TaskSortField>;
export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];
export const SORT_DIRECTION = { asc: "asc", desc: "desc" } as const satisfies Record<
  SortDirection,
  SortDirection
>;

/** Columns a compact task row can carry, in the order a caller asks for them. */
export const TASK_FIELDS = [
  "key",
  "title",
  "status",
  "category",
  "priority",
  "due",
  "project",
  "assignee",
  "owner",
  "labels",
  "milestone",
  "parent",
  "updated",
] as const;
export type TaskField = (typeof TASK_FIELDS)[number];
export const DEFAULT_TASK_FIELDS = [
  "key",
  "title",
  "status",
  "priority",
  "due",
] as const satisfies readonly TaskField[];

export const TASK_INCLUDES = ["body", "links", "subtasks", "history"] as const;
export type TaskInclude = (typeof TASK_INCLUDES)[number];
export const TASK_INCLUDE = {
  body: "body",
  links: "links",
  subtasks: "subtasks",
  history: "history",
} as const satisfies Record<TaskInclude, TaskInclude>;

export const WORK_RESOURCE_KINDS = ["task", "milestone", "project"] as const;
export type WorkResourceKind = (typeof WORK_RESOURCE_KINDS)[number];
export const WORK_RESOURCE_KIND = {
  task: "task",
  milestone: "milestone",
  project: "project",
} as const satisfies Record<WorkResourceKind, WorkResourceKind>;

/** Stands for the signed-in member in an assignee filter. */
export const ASSIGNEE_ME = "me";

export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/;
export const TASK_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}-[1-9][0-9]{0,8}$/;

export const WORK_LIMITS = {
  nameMax: 120,
  titleMax: 300,
  textQueryMax: 200,
  filterValuesMax: 50,
  statusesPerProject: 30,
  labelsPerProject: 100,
  labelsPerTask: 20,
  linksPerTask: 50,
  tasksPerCall: 100,
  spacesPerProject: 20,
  listDefault: 25,
  listMax: 200,
  searchDefault: 10,
  searchMax: 50,
  historyPerTask: 20,
  myTasksMax: 10,
  importMaxItems: 5000,
} as const;
