import { STATUS_CATEGORIES, type StatusCategory, type TaskGroupBy } from "@khizana/shared/work";
import type { ProjectView, TaskPatch } from "./api";
import { TASK_GROUP_BY } from "./closed-sets";
import type { TaskRow } from "./rows";

export interface BoardColumn {
  /** The value a task in this column has; null holds tasks with none. */
  readonly value: string | null;
  readonly category: StatusCategory | null;
  readonly tasks: readonly TaskRow[];
}

function valuesOf(row: TaskRow, by: TaskGroupBy): readonly (string | null)[] {
  switch (by) {
    case TASK_GROUP_BY.status:
      return [row.status];
    case TASK_GROUP_BY.category:
      return [row.category];
    case TASK_GROUP_BY.priority:
      return [row.priority];
    case TASK_GROUP_BY.assignee:
      return [row.assignee];
    case TASK_GROUP_BY.label:
      return row.labels.length === 0 ? [null] : row.labels;
    case TASK_GROUP_BY.milestone:
      return [row.milestone];
    case TASK_GROUP_BY.project:
      return [row.project];
  }
}

function seedValues(by: TaskGroupBy, project: ProjectView | null): (string | null)[] {
  if (by === TASK_GROUP_BY.category) return [...STATUS_CATEGORIES];
  if (by === TASK_GROUP_BY.status && project !== null) {
    return [...project.statuses]
      .sort((a, b) => a.position - b.position)
      .map((status) => status.name);
  }
  return [];
}

function categoryOf(by: TaskGroupBy, value: string | null, project: ProjectView | null) {
  if (by === TASK_GROUP_BY.category) {
    return STATUS_CATEGORIES.find((category) => category === value) ?? null;
  }
  if (by !== TASK_GROUP_BY.status || project === null) return null;
  return project.statuses.find((status) => status.name === value)?.category ?? null;
}

/** Columns in the project's board order for statuses, else in the order rows show them. */
export function groupRows(
  rows: readonly TaskRow[],
  by: TaskGroupBy,
  project: ProjectView | null,
): BoardColumn[] {
  const order = seedValues(by, project);
  const buckets = new Map<string | null, TaskRow[]>(order.map((value) => [value, []]));
  for (const row of rows) {
    for (const value of valuesOf(row, by)) {
      const bucket = buckets.get(value);
      if (bucket === undefined) buckets.set(value, [row]);
      else bucket.push(row);
    }
  }
  return [...buckets].map(([value, tasks]) => ({
    value,
    category: categoryOf(by, value, project),
    tasks,
  }));
}

/** Whether dropping a card into a column of this grouping can change the task. */
export function canMove(by: TaskGroupBy): boolean {
  return by === TASK_GROUP_BY.status || by === TASK_GROUP_BY.category;
}

/** The patch that puts `row` in the column holding `value`, or null when there is none. */
export function movePatch(
  row: TaskRow,
  by: TaskGroupBy,
  value: string | null,
  projects: readonly ProjectView[],
): TaskPatch | null {
  if (value === null) return null;
  if (by === TASK_GROUP_BY.status) return { status: value };
  if (by !== TASK_GROUP_BY.category) return null;
  const project = projects.find((candidate) => candidate.key === row.project);
  const target = [...(project?.statuses ?? [])]
    .sort((a, b) => a.position - b.position)
    .find((status) => status.category === value);
  if (target === undefined) return null;
  return { status: target.name };
}

/** Status grouping needs one project's statuses; across projects the board groups by category. */
export function defaultGrouping(project: ProjectView | null): TaskGroupBy {
  return project === null ? TASK_GROUP_BY.category : TASK_GROUP_BY.status;
}
