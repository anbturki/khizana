import {
  DEFAULT_PRIORITY,
  PRIORITIES,
  type Priority,
  STATUS_CATEGORIES,
  STATUS_CATEGORY,
  type StatusCategory,
  type TaskField,
} from "@khizana/shared/work";
import type { TaskRows } from "./api";

/** The columns every Work screen asks for, so list, board and calendar share one read. */
export const ROW_FIELDS = [
  "key",
  "title",
  "status",
  "category",
  "priority",
  "due",
  "project",
  "assignee",
  "labels",
  "milestone",
] as const satisfies readonly TaskField[];

export interface TaskRow {
  readonly key: string;
  readonly title: string;
  readonly status: string;
  readonly category: StatusCategory;
  readonly priority: Priority;
  readonly due: string | null;
  readonly project: string;
  readonly assignee: string | null;
  readonly labels: readonly string[];
  readonly milestone: string | null;
}

type Cell = TaskRows["rows"][number][number];

function text(cell: Cell | undefined): string | null {
  return typeof cell === "string" ? cell : null;
}

function list(cell: Cell | undefined): readonly string[] {
  if (Array.isArray(cell)) return cell;
  if (typeof cell === "string") return [cell];
  return [];
}

function member<T extends string>(set: readonly T[], value: string | null, fallback: T): T {
  return set.find((candidate) => candidate === value) ?? fallback;
}

/** Turns compact rows into named fields; a column the answer left out reads as empty. */
export function toTaskRows(answer: Pick<TaskRows, "columns" | "rows">): TaskRow[] {
  const at = (field: TaskField) => answer.columns.indexOf(field);
  const index = {
    key: at("key"),
    title: at("title"),
    status: at("status"),
    category: at("category"),
    priority: at("priority"),
    due: at("due"),
    project: at("project"),
    assignee: at("assignee"),
    labels: at("labels"),
    milestone: at("milestone"),
  };
  return answer.rows.map((row) => ({
    key: text(row[index.key]) ?? "",
    title: text(row[index.title]) ?? "",
    status: text(row[index.status]) ?? "",
    category: member(STATUS_CATEGORIES, text(row[index.category]), STATUS_CATEGORY.todo),
    priority: member(PRIORITIES, text(row[index.priority]), DEFAULT_PRIORITY),
    due: text(row[index.due]),
    project: text(row[index.project]) ?? "",
    assignee: text(row[index.assignee]),
    labels: list(row[index.labels]),
    milestone: text(row[index.milestone]),
  }));
}

/** A project as a choice in a list: its key, then its name. */
export function projectLabel(project: { readonly key: string; readonly name: string }): string {
  return `${project.key} ${project.name}`;
}
