import { UnprocessableError } from "@anbase/errors";
import { bindOperation } from "@khizana/host-sdk";
import { TASK_LINK_KIND, WORK_LIMITS } from "@khizana/shared/work";
import { actorOf, audit, indexTask } from "./effects";
import {
  type Area,
  AUDIT_KINDS,
  AUDIT_VERBS,
  compareKeys,
  type Milestone,
  nameKey,
  type Project,
  type Status,
  splitTaskKey,
  type Task,
  type View,
  WORK_APP_ID,
} from "./model";
import {
  claimProjectKey,
  inBatches,
  newId,
  requireRoomFor,
  storeOf,
  type WorkContext,
  type WorkOperation,
  type WorkStore,
} from "./store";
import {
  milestonesOf,
  nonMembers,
  notMemberMessage,
  settleMilestones,
  waitsOn,
  wouldNest,
} from "./task-rules";
import {
  type AreaItem,
  exportWorkSpec,
  importWorkSpec,
  type MilestoneItem,
  type ProjectItem,
  type TaskItem,
  TRANSFER_TYPE,
  type ViewItem,
  type WorkItem,
} from "./transfer-spec";
import { isDoneTask, loadSnapshot, lookupOf, sortedStatuses, type WorkSnapshot } from "./workspace";

const IMPORT_OUTCOMES = ["created", "updated", "unchanged"] as const;
type ImportOutcome = (typeof IMPORT_OUTCOMES)[number];
const [CREATED, UPDATED, UNCHANGED] = IMPORT_OUTCOMES;
const DATA_TARGET = { kind: AUDIT_KINDS.data, id: WORK_APP_ID } as const;
const ITEMS_PATH = "items";

interface Collection<T> {
  put(value: T, expectedVersion: number): Promise<void>;
  versionOf(id: string): number;
}

interface Issue {
  readonly path: string;
  readonly message: string;
}

interface Indexed<T> {
  readonly item: T;
  readonly index: number;
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function outcomeOf(before: unknown, after: unknown): ImportOutcome {
  if (before === undefined) return CREATED;
  return same(before, after) ? UNCHANGED : UPDATED;
}

function sortedNames(names: readonly string[]): string[] {
  return [...names].sort((a, b) => a.localeCompare(b));
}

function areaItem(area: Area): AreaItem {
  return { type: TRANSFER_TYPE.area, name: area.name };
}

function projectItem(project: Project, areas: readonly Area[]): ProjectItem {
  return {
    type: TRANSFER_TYPE.project,
    key: project.key,
    name: project.name,
    area: areas.find((area) => area.id === project.areaId)?.name ?? null,
    statuses: sortedStatuses(project).map((status) => ({
      name: status.name,
      category: status.category,
    })),
    labels: sortedNames(project.labels.map((label) => label.name)),
  };
}

function milestoneItem(milestone: Milestone, projects: readonly Project[]): MilestoneItem {
  return {
    type: TRANSFER_TYPE.milestone,
    project: projects.find((project) => project.id === milestone.projectId)?.key ?? "",
    name: milestone.name,
    due: milestone.due,
  };
}

function viewItem(view: View): ViewItem {
  const { name, kind, filter, sort, groupBy } = view;
  return { type: TRANSFER_TYPE.view, name, kind, filter, sort, groupBy };
}

function taskItem(task: Task, snapshot: WorkSnapshot): TaskItem {
  const facts = lookupOf(snapshot).facts(task);
  return {
    type: TRANSFER_TYPE.task,
    key: task.key,
    project: facts.project,
    title: task.title,
    status: facts.status,
    priority: task.priority,
    due: task.due,
    assignee: task.assignee,
    owner: task.owner,
    parent: task.parent,
    labels: sortedNames(facts.labels),
    milestone: facts.milestone,
    links: task.links.map((link) => ({ kind: link.kind, key: link.key })),
  };
}

export function exportItems(snapshot: WorkSnapshot, views: readonly View[]): WorkItem[] {
  const byName = <T extends { readonly name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
  const milestones = snapshot.milestones
    .map((milestone) => milestoneItem(milestone, snapshot.projects))
    .sort((a, b) => a.project.localeCompare(b.project) || a.name.localeCompare(b.name));
  return [
    ...[...snapshot.areas].sort(byName).map(areaItem),
    ...[...snapshot.projects]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((project) => projectItem(project, snapshot.areas)),
    ...milestones,
    ...[...views].sort(byName).map(viewItem),
    ...[...snapshot.tasks]
      .sort((a, b) => compareKeys(a.key, b.key))
      .map((task) => taskItem(task, snapshot)),
  ];
}

/** Builds every record the import writes, and the outcome of each item, without writing anything. */
class ImportPlan {
  readonly issues: Issue[] = [];
  readonly tally: Record<ImportOutcome, number> = { created: 0, updated: 0, unchanged: 0 };
  readonly areas: Area[];
  readonly projects: Project[];
  readonly milestones: Milestone[];
  readonly views: View[];
  readonly tasks: Task[];
  readonly written = new Set<object>();

  constructor(
    private readonly before: WorkSnapshot,
    views: readonly View[],
    private readonly now: string,
    private readonly actor: string,
  ) {
    this.areas = [...before.areas];
    this.projects = [...before.projects];
    this.milestones = [...before.milestones];
    this.views = [...views];
    this.tasks = [...before.tasks];
  }

  private issue(index: number, field: string, message: string): void {
    this.issues.push({ path: `items.${index}.${field}`, message });
  }

  private record(outcome: ImportOutcome, written: object | null): void {
    this.tally[outcome] += 1;
    if (written !== null && outcome !== UNCHANGED) this.written.add(written);
  }

  private replace<T>(list: T[], current: T | undefined, next: T): void {
    const at = current === undefined ? -1 : list.indexOf(current);
    if (at === -1) list.push(next);
    else list[at] = next;
  }

  private project(key: string): Project | undefined {
    return this.projects.find((project) => project.key === key);
  }

  area({ item }: Indexed<AreaItem>): void {
    const current = this.areas.find((area) => nameKey(area.name) === nameKey(item.name));
    const next: Area = { id: current?.id ?? newId(), name: item.name };
    const outcome = outcomeOf(current, next);
    this.replace(this.areas, current, next);
    this.record(outcome, next);
  }

  projectItem({ item, index }: Indexed<ProjectItem>): void {
    const current = this.project(item.key);
    const areaName = item.area;
    const area =
      areaName === null
        ? null
        : this.areas.find((candidate) => nameKey(candidate.name) === nameKey(areaName));
    if (area === undefined) {
      this.issue(index, "area", `There is no area "${areaName}".`);
      return;
    }
    const kept = current?.statuses ?? [];
    const named = item.statuses.map((status): Status => {
      const match = kept.find((old) => nameKey(old.name) === nameKey(status.name));
      return {
        id: match?.id ?? newId(),
        name: status.name,
        category: status.category,
        position: 0,
      };
    });
    const rest = kept
      .filter((old) => !named.some((status) => status.id === old.id))
      .sort((a, b) => a.position - b.position);
    const statuses = [...named, ...rest].map((status, position) => ({ ...status, position }));
    const oldLabels = current?.labels ?? [];
    const added = item.labels
      .filter((name) => !oldLabels.some((label) => nameKey(label.name) === nameKey(name)))
      .map((name) => ({ id: newId(), name }));
    const labels = [...oldLabels, ...added];
    if (statuses.length > WORK_LIMITS.statusesPerProject) {
      const most = WORK_LIMITS.statusesPerProject;
      this.issue(
        index,
        "statuses",
        `${item.key} would have ${statuses.length} statuses; at most ${most}.`,
      );
      return;
    }
    if (labels.length > WORK_LIMITS.labelsPerProject) {
      const most = WORK_LIMITS.labelsPerProject;
      this.issue(
        index,
        "labels",
        `${item.key} would have ${labels.length} labels; at most ${most}.`,
      );
      return;
    }
    const next: Project = {
      id: current?.id ?? newId(),
      key: item.key,
      name: item.name,
      areaId: area?.id ?? null,
      nextNumber: current?.nextNumber ?? 1,
      statuses,
      labels,
      spaceIds: current?.spaceIds ?? [],
      createdAt: current?.createdAt ?? this.now,
    };
    this.replace(this.projects, current, next);
    this.record(outcomeOf(current, next), next);
  }

  milestone({ item, index }: Indexed<MilestoneItem>): void {
    const project = this.project(item.project);
    if (project === undefined) {
      this.issue(index, "project", `There is no project ${item.project}.`);
      return;
    }
    const current = this.milestones.find(
      (milestone) =>
        milestone.projectId === project.id && nameKey(milestone.name) === nameKey(item.name),
    );
    const next: Milestone = {
      id: current?.id ?? newId(),
      projectId: project.id,
      name: item.name,
      due: item.due,
      completedAt: current?.completedAt ?? null,
    };
    this.replace(this.milestones, current, next);
    this.record(outcomeOf(current, next), next);
  }

  view({ item }: Indexed<ViewItem>): void {
    const current = this.views.find((view) => nameKey(view.name) === nameKey(item.name));
    const { type: _type, ...fields } = item;
    const next: View = { id: current?.id ?? newId(), ...fields };
    this.replace(this.views, current, next);
    this.record(outcomeOf(current, next), next);
  }

  private labelIds(project: Project, item: TaskItem, index: number): string[] {
    return item.labels.flatMap((name) => {
      const label = project.labels.find((candidate) => nameKey(candidate.name) === nameKey(name));
      if (label === undefined)
        this.issue(index, "labels", `Project ${project.key} has no label "${name}".`);
      return label === undefined ? [] : [label.id];
    });
  }

  private milestoneId(project: Project, item: TaskItem, index: number): string | null | undefined {
    const name = item.milestone;
    if (name === null) return null;
    const found = this.milestones.find(
      (milestone) =>
        milestone.projectId === project.id && nameKey(milestone.name) === nameKey(name),
    );
    if (found === undefined) this.issue(index, "milestone", `There is no milestone "${name}".`);
    return found?.id;
  }

  private checkPointers(item: TaskItem, index: number, knownKeys: ReadonlySet<string>): void {
    const pointers = [item.parent, ...item.links.map((link) => link.key)];
    for (const key of pointers) {
      if (key !== null && !knownKeys.has(key))
        this.issue(index, "links", `There is no task ${key}.`);
    }
  }

  task({ item, index }: Indexed<TaskItem>, knownKeys: ReadonlySet<string>): void {
    const project = this.project(item.project);
    const status = project?.statuses.find(
      (candidate) => nameKey(candidate.name) === nameKey(item.status),
    );
    if (project === undefined || status === undefined) {
      this.issue(index, "status", `Project ${item.project} has no status "${item.status}".`);
      return;
    }
    const labelIds = this.labelIds(project, item, index);
    const milestoneId = this.milestoneId(project, item, index);
    this.checkPointers(item, index, knownKeys);
    if (milestoneId === undefined) return;
    const current = this.tasks.find((task) => task.key === item.key);
    const next: Task = {
      key: item.key,
      projectId: project.id,
      title: item.title,
      statusId: status.id,
      priority: item.priority,
      due: item.due,
      assignee: item.assignee,
      owner: current?.owner ?? this.actor,
      parent: item.parent,
      links: item.links,
      labelIds,
      milestoneId,
      bodyPageId: current?.bodyPageId ?? null,
      bodyLinkId: current?.bodyLinkId ?? null,
      createdAt: current?.createdAt ?? this.now,
      updatedAt: this.now,
      completedAt: current?.completedAt ?? null,
      history: current?.history ?? [
        { at: this.now, by: this.actor, fields: [AUDIT_VERBS.imported] },
      ],
    };
    const outcome = this.taskOutcome(current, item);
    if (outcome === UNCHANGED) {
      this.record(outcome, null);
      return;
    }
    this.replace(this.tasks, current, next);
    this.record(outcome, next);
  }

  /** Compared in export form, so label order, timestamps and the owner never count as a change. */
  private taskOutcome(current: Task | undefined, item: TaskItem): ImportOutcome {
    if (current === undefined) return CREATED;
    const normalized = { ...item, owner: current.owner, labels: sortedNames(item.labels) };
    return same(taskItem(current, this.before), normalized) ? UNCHANGED : UPDATED;
  }

  refuseAssignees(imported: readonly Indexed<TaskItem>[], outside: ReadonlySet<string>): void {
    for (const { item, index } of imported) {
      if (item.assignee !== null && outside.has(item.assignee)) {
        this.issue(index, "assignee", `${item.key}: ${notMemberMessage(item.assignee)}`);
      }
    }
  }

  /** Refuses a parent loop or a blocked-by loop among the tasks as they will be after the import. */
  checkGraph(imported: readonly Indexed<TaskItem>[]): void {
    const byKey = new Map(this.tasks.map((task) => [task.key, task]));
    for (const { item, index } of imported) {
      if (item.parent !== null && wouldNest(byKey, item.key, item.parent)) {
        this.issue(
          index,
          "parent",
          `${item.parent} cannot be the parent of ${item.key}: that makes a loop.`,
        );
      }
      if (item.links.some((link) => link.key === item.key)) {
        this.issue(index, "links", `${item.key} cannot link to itself.`);
        continue;
      }
      const blockers = item.links.filter((link) => link.kind === TASK_LINK_KIND.blockedBy);
      if (blockers.some((link) => waitsOn(this.tasks, link.key, item.key))) {
        this.issue(index, "links", `${item.key} has blocked-by links that make a loop.`);
      }
    }
  }

  /** Projects the import adds; each also claims its key. */
  newProjects(): Project[] {
    const known = new Set(this.before.projects.map((project) => project.id));
    return this.projects.filter((project) => !known.has(project.id));
  }

  /** Numbers new tasks after the highest imported key of each project. */
  reserveNumbers(): void {
    for (const [at, project] of this.projects.entries()) {
      const numbers = this.tasks
        .filter((task) => splitTaskKey(task.key).project === project.key)
        .map((task) => splitTaskKey(task.key).number);
      const nextNumber = Math.max(project.nextNumber, ...numbers.map((number) => number + 1));
      if (nextNumber === project.nextNumber) continue;
      const next = { ...project, nextNumber };
      this.projects[at] = next;
      this.written.delete(project);
      this.written.add(next);
    }
  }

  completeTasks(): void {
    const lookup = lookupOf({ projects: this.projects, milestones: this.milestones });
    for (const [at, task] of this.tasks.entries()) {
      if (!this.written.has(task)) continue;
      const done = isDoneTask(lookup, task);
      const completedAt = done ? (task.completedAt ?? this.now) : null;
      if (completedAt === task.completedAt) continue;
      const next = { ...task, completedAt };
      this.tasks[at] = next;
      this.written.delete(task);
      this.written.add(next);
    }
  }

  snapshot(): WorkSnapshot {
    return {
      areas: this.areas,
      projects: this.projects,
      milestones: this.milestones,
      tasks: this.tasks,
    };
  }
}

interface ItemsByType {
  readonly areas: Indexed<AreaItem>[];
  readonly projects: Indexed<ProjectItem>[];
  readonly milestones: Indexed<MilestoneItem>[];
  readonly views: Indexed<ViewItem>[];
  readonly tasks: Indexed<TaskItem>[];
}

function byType(items: readonly WorkItem[]): ItemsByType {
  const sorted: ItemsByType = { areas: [], projects: [], milestones: [], views: [], tasks: [] };
  for (const [index, item] of items.entries()) {
    switch (item.type) {
      case TRANSFER_TYPE.area:
        sorted.areas.push({ item, index });
        break;
      case TRANSFER_TYPE.project:
        sorted.projects.push({ item, index });
        break;
      case TRANSFER_TYPE.milestone:
        sorted.milestones.push({ item, index });
        break;
      case TRANSFER_TYPE.view:
        sorted.views.push({ item, index });
        break;
      case TRANSFER_TYPE.task:
        sorted.tasks.push({ item, index });
        break;
    }
  }
  return sorted;
}

function changedIn<T extends object>(plan: ImportPlan, list: readonly T[]): T[] {
  return list.filter((value) => plan.written.has(value));
}

/** Counts each record as it is stored, so a partial import is reported as such. */
async function writePlan(
  ctx: WorkContext,
  store: WorkStore,
  plan: ImportPlan,
  stored: { count: number },
): Promise<void> {
  const save = async <T>(collection: Collection<T>, value: T, id: string) => {
    await collection.put(value, collection.versionOf(id));
    stored.count += 1;
  };
  await inBatches(changedIn(plan, plan.areas), (area) => save(store.areas, area, area.id));
  await inBatches(plan.newProjects(), (project) =>
    claimProjectKey(store, { key: project.key, projectId: project.id }),
  );
  await inBatches(changedIn(plan, plan.projects), (project) =>
    save(store.projects, project, project.id),
  );
  await inBatches(changedIn(plan, plan.milestones), (milestone) =>
    save(store.milestones, milestone, milestone.id),
  );
  await inBatches(changedIn(plan, plan.views), (view) => save(store.views, view, view.id));
  const lookup = lookupOf(plan.snapshot());
  await inBatches(changedIn(plan, plan.tasks), async (task) => {
    await save(store.tasks, task, task.key);
    await indexTask(ctx, lookup.facts(task), task.updatedAt);
  });
}

export function createTransferOperations(clock: () => Date): WorkOperation[] {
  const exportWork = bindOperation(exportWorkSpec, {
    async handle(ctx: WorkContext) {
      const store = storeOf(ctx);
      const [snapshot, views] = await Promise.all([loadSnapshot(store), store.views.all()]);
      return { items: exportItems(snapshot, views) };
    },
  });

  const importWork = bindOperation(importWorkSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const [snapshot, views] = await Promise.all([loadSnapshot(store), store.views.all()]);
      const now = clock().toISOString();
      const plan = new ImportPlan(snapshot, views, now, actorOf(ctx));
      const items = byType(input.items);
      const imported = items.tasks.map(({ item }) => item.key);
      const knownKeys = new Set([...snapshot.tasks.map((task) => task.key), ...imported]);
      for (const entry of items.areas) plan.area(entry);
      for (const entry of items.projects) plan.projectItem(entry);
      for (const entry of items.milestones) plan.milestone(entry);
      for (const entry of items.views) plan.view(entry);
      for (const entry of items.tasks) plan.task(entry, knownKeys);
      const assignees = items.tasks.flatMap(({ item }) => item.assignee ?? []);
      plan.refuseAssignees(items.tasks, await nonMembers(ctx, assignees));
      if (plan.issues.length === 0) plan.checkGraph(items.tasks);
      if (plan.issues.length > 0) throw new UnprocessableError(plan.issues);
      plan.reserveNumbers();
      plan.completeTasks();
      await requireRoomFor(store, plan.tally.created + plan.newProjects().length, ITEMS_PATH);
      const stored = { count: 0 };
      try {
        await writePlan(ctx, store, plan, stored);
      } finally {
        await audit(ctx, AUDIT_VERBS.imported, DATA_TARGET, {
          ...plan.tally,
          stored: stored.count,
        });
      }
      await settleMilestones(ctx, store, milestonesOf(changedIn(plan, plan.tasks)), now);
      return plan.tally;
    },
  });

  return [exportWork, importWork];
}
