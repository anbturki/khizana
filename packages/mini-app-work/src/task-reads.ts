import { bindOperation, formatRef, PAGE_RESOURCE_KIND, PLATFORM_APP } from "@khizana/host-sdk";
import {
  DEFAULT_TASK_FIELDS,
  SORT_DIRECTION,
  TASK_INCLUDE,
  TASK_SORT_FIELD,
  type TaskField,
  type TaskGroupBy,
  type TaskInclude,
  VIEW_KIND,
  WORK_LIMITS,
  WORK_RESOURCE_KIND,
} from "@khizana/shared/work";
import { createTaskQueryEngine, type TaskFacts } from "./filter/engine";
import { DEFAULT_SORT, type Task, type TaskFilter, type TaskSort, WORK_PERMISSION } from "./model";
import { findView } from "./planning";
import {
  getTaskSpec,
  listTasksSpec,
  myTasksSpec,
  runViewSpec,
  searchSpec,
  summarizeSpec,
} from "./spec-tasks";
import { optionalPort, storeOf, type WorkContext, type WorkOperation } from "./store";
import { linksViewOf } from "./task-rules";
import { cellOf, findTask, isClosed, loadSnapshot, lookupOf, type WorkSnapshot } from "./workspace";

const engine = createTaskQueryEngine();

/** The row column that shows what a grouping groups by. */
const GROUP_FIELD: Record<TaskGroupBy, TaskField> = {
  status: "status",
  category: "category",
  priority: "priority",
  assignee: "assignee",
  label: "labels",
  milestone: "milestone",
  project: "project",
};
const CALENDAR_FIELD: TaskField = "due";
const SOONEST_DUE: TaskSort = { field: TASK_SORT_FIELD.due, direction: SORT_DIRECTION.asc };

interface RowsRequest {
  readonly filter: TaskFilter;
  readonly sort: TaskSort;
  readonly fields: readonly TaskField[];
  readonly limit: number;
  readonly cursor: string | undefined;
}

function asList<T extends string>(value: T | T[] | undefined): readonly T[] | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" ? [value] : value;
}

function viewerOf(ctx: WorkContext): string | null {
  return ctx.actor.userId;
}

function factsOf(snapshot: WorkSnapshot): TaskFacts[] {
  const lookup = lookupOf(snapshot);
  return snapshot.tasks.map((task) => lookup.facts(task));
}

function rowsOf(ctx: WorkContext, snapshot: WorkSnapshot, request: RowsRequest) {
  const selected = engine.select(factsOf(snapshot), request.filter, viewerOf(ctx));
  const sorted = engine.sort(selected, request.sort);
  const page = engine.page(sorted, request.limit, request.cursor);
  return {
    columns: [...request.fields],
    rows: page.rows.map((facts) => request.fields.map((field) => cellOf(facts, field))),
    total: selected.length,
    next: page.next,
  };
}

function withField(fields: readonly TaskField[], field: TaskField | null): TaskField[] {
  if (field === null || fields.includes(field)) return [...fields];
  return [...fields, field];
}

function detailOf(snapshot: WorkSnapshot, task: Task) {
  const facts = lookupOf(snapshot).facts(task);
  return {
    key: task.key,
    title: task.title,
    project: facts.project,
    status: facts.status,
    category: facts.category,
    priority: task.priority,
    due: task.due,
    assignee: task.assignee,
    owner: task.owner,
    parent: task.parent,
    labels: facts.labels,
    milestone: facts.milestone,
    bodyPage: task.bodyPageId,
    created: task.createdAt,
    updated: task.updatedAt,
    completed: task.completedAt,
  };
}

async function bodyOf(ctx: WorkContext, task: Task) {
  if (task.bodyPageId === null) return null;
  const ref = { app: PLATFORM_APP, kind: PAGE_RESOURCE_KIND, id: task.bodyPageId };
  const [resolved] =
    (await optionalPort(ctx, WORK_PERMISSION.referencesRead)?.resolve([ref])) ?? [];
  return { pageId: task.bodyPageId, uri: formatRef(ref), title: resolved?.card?.title ?? null };
}

function subtasksOf(snapshot: WorkSnapshot, task: Task) {
  const lookup = lookupOf(snapshot);
  return snapshot.tasks
    .filter((child) => child.parent === task.key)
    .map((child) => ({ key: child.key, title: child.title, status: lookup.facts(child).status }));
}

/** Without the search index, matches the key or title as the list filter does. */
function textHits(snapshot: WorkSnapshot, text: string, limit: number) {
  const selected = engine.select(factsOf(snapshot), { text }, null);
  const best = engine.sort(selected, DEFAULT_SORT).slice(0, limit);
  return best.map((facts) => ({ key: facts.key, title: facts.title, snippet: facts.title }));
}

function createListOperations(): WorkOperation[] {
  const listTasks = bindOperation(listTasksSpec, {
    async handle(ctx: WorkContext, input) {
      const snapshot = await loadSnapshot(storeOf(ctx));
      return rowsOf(ctx, snapshot, {
        filter: input.filter,
        sort: input.sort ?? DEFAULT_SORT,
        fields: asList(input.fields) ?? DEFAULT_TASK_FIELDS,
        limit: input.limit,
        cursor: input.cursor,
      });
    },
  });

  const runView = bindOperation(runViewSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const view = findView(await store.views.all(), input.view);
      const snapshot = await loadSnapshot(store);
      const asked = asList(input.fields) ?? DEFAULT_TASK_FIELDS;
      const grouped = withField(asked, view.groupBy === null ? null : GROUP_FIELD[view.groupBy]);
      const fields = withField(grouped, view.kind === VIEW_KIND.calendar ? CALENDAR_FIELD : null);
      const rows = rowsOf(ctx, snapshot, {
        filter: view.filter,
        sort: view.sort,
        fields,
        limit: input.limit,
        cursor: input.cursor,
      });
      return { ...rows, view };
    },
  });

  const summarize = bindOperation(summarizeSpec, {
    async handle(ctx: WorkContext, input) {
      const snapshot = await loadSnapshot(storeOf(ctx));
      const selected = engine.select(factsOf(snapshot), input.filter, viewerOf(ctx));
      const groups = engine.count(selected, input.by);
      return {
        by: input.by,
        total: selected.length,
        groups: groups.map(({ group, count }): [string | null, number] => [group, count]),
      };
    },
  });

  return [listTasks, runView, summarize];
}

function createTaskReadOperations(): WorkOperation[] {
  const getTask = bindOperation(getTaskSpec, {
    async handle(ctx: WorkContext, input) {
      const snapshot = await loadSnapshot(storeOf(ctx));
      const task = findTask(snapshot.tasks, input.key);
      const include = new Set<TaskInclude>(asList(input.include) ?? []);
      return {
        task: detailOf(snapshot, task),
        body: include.has(TASK_INCLUDE.body) ? await bodyOf(ctx, task) : undefined,
        links: include.has(TASK_INCLUDE.links) ? linksViewOf(task, snapshot.tasks) : undefined,
        subtasks: include.has(TASK_INCLUDE.subtasks) ? subtasksOf(snapshot, task) : undefined,
        history: include.has(TASK_INCLUDE.history) ? task.history : undefined,
      };
    },
  });

  const search = bindOperation(searchSpec, {
    async handle(ctx: WorkContext, input) {
      const search = optionalPort(ctx, WORK_PERMISSION.search);
      if (search === undefined) {
        const snapshot = await loadSnapshot(storeOf(ctx));
        return { hits: textHits(snapshot, input.text, input.limit) };
      }
      const hits = await search.query(input.text, input.limit);
      const tasks = hits.filter((hit) => hit.kind === WORK_RESOURCE_KIND.task);
      return {
        hits: tasks.map((hit) => ({ key: hit.id, title: hit.title, snippet: hit.snippet })),
      };
    },
  });

  const myTasks = bindOperation(myTasksSpec, {
    async handle(ctx: WorkContext) {
      const snapshot = await loadSnapshot(storeOf(ctx));
      const me = viewerOf(ctx);
      const mine = factsOf(snapshot).filter((facts) => {
        const assignedToMe = facts.assignee !== null && facts.assignee === me;
        const ownedUnassigned = facts.assignee === null && facts.owner === me;
        return (assignedToMe || ownedUnassigned) && !isClosed(facts.category);
      });
      const sorted = engine.sort(mine, SOONEST_DUE);
      const items = sorted.slice(0, WORK_LIMITS.myTasksMax).map((facts) => ({
        title: `${facts.key} ${facts.title}`,
        subtitle: facts.due === null ? facts.status : `${facts.status}, due ${facts.due}`,
      }));
      return { items, count: mine.length };
    },
    parseTelegram: () => ({}),
    formatTelegram(output) {
      if (output.count === 0) return "No open tasks.";
      const lines = output.items.map((item) => `${item.title} (${item.subtitle})`);
      const more = output.count - output.items.length;
      return more > 0 ? [...lines, `and ${more} more`].join("\n") : lines.join("\n");
    },
  });

  return [getTask, search, myTasks];
}

export function createReadOperations(): WorkOperation[] {
  return [...createListOperations(), ...createTaskReadOperations()];
}
