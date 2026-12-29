import type { taskFilterSchema } from "@khizana/mini-app-work";
import {
  PRIORITIES,
  PROJECT_KEY_PATTERN,
  SORT_DIRECTION,
  SORT_DIRECTIONS,
  type SortDirection,
  STATUS_CATEGORIES,
  TASK_KEY_PATTERN,
  TASK_SORT_FIELD,
  TASK_SORT_FIELDS,
  type TaskSortField,
  VIEW_KIND,
  VIEW_KINDS,
  type ViewKind,
  WORK_LIMITS,
} from "@khizana/shared/work";
import type { z } from "zod";

export const WORK_SCREEN = {
  tasks: "tasks",
  projects: "projects",
  views: "views",
} as const;
export type WorkScreen = (typeof WORK_SCREEN)[keyof typeof WORK_SCREEN];
export const WORK_SCREENS: readonly WorkScreen[] = Object.values(WORK_SCREEN);

/**
 * Every query parameter the Work pages read; nothing else in the app spells one. The host's
 * spotlight already owns `search`, so the Work spotlight is `find`.
 */
export const WORK_PARAMS = {
  screen: "screen",
  layout: "layout",
  view: "view",
  project: "project",
  category: "category",
  priority: "priority",
  label: "label",
  milestone: "milestone",
  assignee: "assignee",
  text: "q",
  sort: "sort",
  direction: "direction",
  month: "month",
  task: "task",
  newTask: "new-task",
  newProject: "new-project",
  editProject: "edit-project",
  newView: "new-view",
  editView: "edit-view",
  filters: "filters",
  find: "find",
} as const;
export type WorkParam = (typeof WORK_PARAMS)[keyof typeof WORK_PARAMS];

/** The parameters that narrow or order the task list; a saved view replaces them all. */
const FILTER_PARAMS: readonly WorkParam[] = [
  WORK_PARAMS.category,
  WORK_PARAMS.priority,
  WORK_PARAMS.label,
  WORK_PARAMS.milestone,
  WORK_PARAMS.assignee,
  WORK_PARAMS.text,
  WORK_PARAMS.sort,
  WORK_PARAMS.direction,
];

export type TaskFilterInput = z.input<typeof taskFilterSchema>;

export interface TaskOrder {
  readonly field: TaskSortField;
  readonly direction: SortDirection;
}

export const DEFAULT_ORDER: TaskOrder = {
  field: TASK_SORT_FIELD.key,
  direction: SORT_DIRECTION.asc,
};

const DEFAULT_SCREEN: WorkScreen = WORK_SCREEN.tasks;
const DEFAULT_LAYOUT: ViewKind = VIEW_KIND.list;
const SAVED_VIEW_ID = /^[a-f0-9]{16}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function oneOf<T extends string>(set: readonly T[], value: string | null): T | null {
  return set.find((member) => member === value) ?? null;
}

function allOf<T extends string>(set: readonly T[], values: readonly string[]): T[] {
  return set.filter((member) => values.includes(member));
}

function names(params: URLSearchParams, param: WorkParam): string[] {
  return params
    .getAll(param)
    .map((value) => value.trim())
    .filter((value) => value !== "" && value.length <= WORK_LIMITS.nameMax)
    .slice(0, WORK_LIMITS.filterValuesMax);
}

function nonEmpty<T>(values: readonly T[]): T[] | undefined {
  if (values.length === 0) return undefined;
  return [...values];
}

export function readScreen(params: URLSearchParams): WorkScreen {
  return oneOf(WORK_SCREENS, params.get(WORK_PARAMS.screen)) ?? DEFAULT_SCREEN;
}

export function readLayout(params: URLSearchParams): ViewKind {
  return oneOf(VIEW_KINDS, params.get(WORK_PARAMS.layout)) ?? DEFAULT_LAYOUT;
}

export function readSavedView(params: URLSearchParams, param: WorkParam = WORK_PARAMS.view) {
  const value = params.get(param);
  if (value === null || !SAVED_VIEW_ID.test(value)) return null;
  return value;
}

export function readProjectKey(params: URLSearchParams): string | null {
  const value = params.get(WORK_PARAMS.project);
  if (value === null || !PROJECT_KEY_PATTERN.test(value)) return null;
  return value;
}

export function readTaskKey(params: URLSearchParams): string | null {
  const value = params.get(WORK_PARAMS.task);
  if (value === null || !TASK_KEY_PATTERN.test(value)) return null;
  return value;
}

/** The filter the URL describes; values that are not in a closed set are dropped. */
export function readFilter(params: URLSearchParams): TaskFilterInput {
  const project = readProjectKey(params);
  const text = (params.get(WORK_PARAMS.text) ?? "").trim().slice(0, WORK_LIMITS.textQueryMax);
  return {
    project: project === null ? undefined : [project],
    category: nonEmpty(allOf(STATUS_CATEGORIES, params.getAll(WORK_PARAMS.category))),
    priority: nonEmpty(allOf(PRIORITIES, params.getAll(WORK_PARAMS.priority))),
    label: nonEmpty(names(params, WORK_PARAMS.label)),
    milestone: nonEmpty(names(params, WORK_PARAMS.milestone)),
    assignee: nonEmpty(names(params, WORK_PARAMS.assignee)),
    text: text === "" ? undefined : text,
  };
}

export function readOrder(params: URLSearchParams): TaskOrder {
  return {
    field: oneOf(TASK_SORT_FIELDS, params.get(WORK_PARAMS.sort)) ?? DEFAULT_ORDER.field,
    direction: oneOf(SORT_DIRECTIONS, params.get(WORK_PARAMS.direction)) ?? DEFAULT_ORDER.direction,
  };
}

/** `YYYY-MM` from the URL, or null when absent or not a month. */
export function readMonth(params: URLSearchParams): string | null {
  const value = params.get(WORK_PARAMS.month);
  if (value === null || !MONTH.test(value)) return null;
  return value;
}

/** How many filter fields beyond the project are set, for the filter button's count. */
export function countFilters(filter: TaskFilterInput): number {
  const fields = [
    filter.category,
    filter.priority,
    filter.label,
    filter.milestone,
    filter.assignee,
  ];
  return fields.filter((values) => values !== undefined).length;
}

export type WorkLinkParams = Partial<Record<WorkParam, string | readonly string[]>>;

/** Changes that remove every filter but the project. */
export function clearedFilters(): WorkLinkParams {
  return Object.fromEntries(FILTER_PARAMS.map((param) => [param, []]));
}

/** A query string for `base` holding exactly `values`; empty values are left out. */
export function workHref(base: string, values: WorkLinkParams = {}): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    const list: readonly string[] = typeof value === "string" ? [value] : (value ?? []);
    for (const item of list) {
      if (item !== "") params.append(name, item);
    }
  }
  const query = params.toString();
  if (query === "") return base;
  return `${base}?${query}`;
}

/** The current query with `changes` applied: a value replaces, an empty list removes. */
export function withValues(current: URLSearchParams, changes: WorkLinkParams): string {
  const params = new URLSearchParams(current.toString());
  for (const [name, value] of Object.entries(changes)) {
    params.delete(name);
    const list: readonly string[] = typeof value === "string" ? [value] : (value ?? []);
    for (const item of list) {
      if (item !== "") params.append(name, item);
    }
  }
  const query = params.toString();
  return query === "" ? "" : `?${query}`;
}
