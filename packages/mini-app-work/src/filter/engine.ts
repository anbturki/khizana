import {
  ASSIGNEE_ME,
  PRIORITIES,
  type Priority,
  type StatusCategory,
  TASK_GROUP_BY,
  type TaskGroupBy,
  type TaskSortField,
} from "@khizana/shared/work";
import { compareKeys, nameKey, type TaskFilter, type TaskSort } from "../model";

/** One task as flat facts: names instead of ids, so the engine needs nothing else to filter, sort or group. */
export interface TaskFacts {
  readonly key: string;
  readonly title: string;
  readonly project: string;
  readonly status: string;
  readonly category: StatusCategory;
  readonly priority: Priority;
  readonly due: string | null;
  readonly assignee: string | null;
  readonly owner: string;
  readonly labels: string[];
  readonly milestone: string | null;
  readonly parent: string | null;
  readonly created: string;
  readonly updated: string;
}

export interface GroupCount {
  readonly group: string | null;
  readonly count: number;
}

export interface FactsPage {
  readonly rows: readonly TaskFacts[];
  readonly next: string | null;
}

/** Filter, sort, group and page over task facts; app-owned in v1, a host module later as a pure add. */
export interface TaskQueryEngine {
  select(facts: readonly TaskFacts[], filter: TaskFilter, viewer: string | null): TaskFacts[];
  sort(facts: readonly TaskFacts[], sort: TaskSort): TaskFacts[];
  count(facts: readonly TaskFacts[], by: TaskGroupBy): GroupCount[];
  page(facts: readonly TaskFacts[], limit: number, cursor: string | undefined): FactsPage;
}

type Predicate = (facts: TaskFacts) => boolean;

function anyName(wanted: readonly string[] | undefined, value: (facts: TaskFacts) => string[]) {
  if (wanted === undefined) return null;
  const keys = new Set(wanted.map(nameKey));
  return (facts: TaskFacts) => value(facts).some((name) => keys.has(nameKey(name)));
}

function oneOf<T>(wanted: readonly T[] | undefined, value: (facts: TaskFacts) => T) {
  if (wanted === undefined) return null;
  return (facts: TaskFacts) => wanted.includes(value(facts));
}

function assigneeIn(wanted: readonly string[] | undefined, viewer: string | null) {
  if (wanted === undefined) return null;
  const ids = wanted.map((id) => (id === ASSIGNEE_ME ? viewer : id));
  return (facts: TaskFacts) => facts.assignee !== null && ids.includes(facts.assignee);
}

function dueWithin(from: string | undefined, to: string | undefined) {
  if (from === undefined && to === undefined) return null;
  return (facts: TaskFacts) => {
    if (facts.due === null) return false;
    const afterFrom = from === undefined || facts.due >= from;
    const beforeTo = to === undefined || facts.due <= to;
    return afterFrom && beforeTo;
  };
}

function textIn(text: string | undefined) {
  if (text === undefined) return null;
  const needle = text.toLowerCase();
  return (facts: TaskFacts) =>
    facts.key.toLowerCase().includes(needle) || facts.title.toLowerCase().includes(needle);
}

function predicates(filter: TaskFilter, viewer: string | null): Predicate[] {
  const all = [
    oneOf(filter.project, (facts) => facts.project),
    oneOf(filter.category, (facts) => facts.category),
    anyName(filter.status, (facts) => [facts.status]),
    oneOf(filter.priority, (facts) => facts.priority),
    assigneeIn(filter.assignee, viewer),
    anyName(filter.label, (facts) => [...facts.labels]),
    anyName(filter.milestone, (facts) => (facts.milestone === null ? [] : [facts.milestone])),
    filter.parent === undefined ? null : (facts: TaskFacts) => facts.parent === filter.parent,
    dueWithin(filter.dueFrom, filter.dueTo),
    textIn(filter.text),
  ];
  return all.filter((predicate): predicate is Predicate => predicate !== null);
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b);
}

/** Absent values sort last in either direction. */
function compareNullable(a: string | null, b: string | null, direction: number): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return compareText(a, b) * direction;
}

type Compare = (a: TaskFacts, b: TaskFacts, direction: number) => number;

function directed(compare: (a: TaskFacts, b: TaskFacts) => number): Compare {
  return (a, b, direction) => compare(a, b) * direction;
}

const COMPARE: Record<TaskSortField, Compare> = {
  key: directed((a, b) => compareKeys(a.key, b.key)),
  title: directed((a, b) => compareText(a.title, b.title)),
  priority: directed((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)),
  due: (a, b, direction) => compareNullable(a.due, b.due, direction),
  created: directed((a, b) => compareText(a.created, b.created)),
  updated: directed((a, b) => compareText(a.updated, b.updated)),
};

const DIRECTION = { asc: 1, desc: -1 } as const;

function groupsOf(facts: TaskFacts, by: TaskGroupBy): readonly (string | null)[] {
  switch (by) {
    case TASK_GROUP_BY.status:
      return [facts.status];
    case TASK_GROUP_BY.category:
      return [facts.category];
    case TASK_GROUP_BY.priority:
      return [facts.priority];
    case TASK_GROUP_BY.assignee:
      return [facts.assignee];
    case TASK_GROUP_BY.label:
      return facts.labels.length === 0 ? [null] : facts.labels;
    case TASK_GROUP_BY.milestone:
      return [facts.milestone];
    case TASK_GROUP_BY.project:
      return [facts.project];
  }
}

const CURSOR_PATTERN = /^[0-9]{1,6}$/;

function offsetOf(cursor: string | undefined): number {
  if (cursor === undefined || !CURSOR_PATTERN.test(cursor)) return 0;
  return Number(cursor);
}

export function createTaskQueryEngine(): TaskQueryEngine {
  return {
    select(facts, filter, viewer) {
      const checks = predicates(filter, viewer);
      return facts.filter((row) => checks.every((check) => check(row)));
    },
    sort(facts, sort) {
      const direction = DIRECTION[sort.direction];
      const compare = COMPARE[sort.field];
      return [...facts].sort((a, b) => compare(a, b, direction) || compareKeys(a.key, b.key));
    },
    count(facts, by) {
      const counts = new Map<string | null, number>();
      for (const row of facts) {
        for (const group of groupsOf(row, by)) counts.set(group, (counts.get(group) ?? 0) + 1);
      }
      return [...counts]
        .map(([group, count]) => ({ group, count }))
        .sort((a, b) => b.count - a.count || compareNullable(a.group, b.group, 1));
    },
    page(facts, limit, cursor) {
      const start = offsetOf(cursor);
      const end = start + limit;
      const next = end < facts.length ? String(end) : null;
      return { rows: facts.slice(start, end), next };
    },
  };
}
