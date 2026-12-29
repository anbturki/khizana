import { NotFoundError } from "@anbase/errors";
import {
  CLOSED_STATUS_CATEGORIES,
  INBOX_STATUS_CATEGORIES,
  STATUS_CATEGORY,
  type StatusCategory,
  type TaskField,
} from "@khizana/shared/work";
import type { TaskFacts } from "./filter/engine";
import {
  type Area,
  type Label,
  type Milestone,
  type Project,
  type Status,
  sameName,
  type Task,
} from "./model";
import { invalid, type WorkStore } from "./store";

/** Everything a read or a cross-record check needs, loaded once per call. */
export interface WorkSnapshot {
  readonly areas: readonly Area[];
  readonly projects: readonly Project[];
  readonly milestones: readonly Milestone[];
  readonly tasks: readonly Task[];
}

export async function loadSnapshot(store: WorkStore): Promise<WorkSnapshot> {
  const [areas, projects, milestones, tasks] = await Promise.all([
    store.areas.all(),
    store.projects.all(),
    store.milestones.all(),
    store.tasks.all(),
  ]);
  return { areas, projects, milestones, tasks };
}

function byIdOrName<T extends { readonly id: string; readonly name: string }>(
  values: readonly T[],
  ref: string,
): T | undefined {
  return (
    values.find((value) => value.id === ref) ?? values.find((value) => sameName(value.name, ref))
  );
}

export function findArea(areas: readonly Area[], ref: string): Area {
  const area = byIdOrName(areas, ref);
  if (area === undefined) throw new NotFoundError();
  return area;
}

export function findProject(projects: readonly Project[], ref: string): Project {
  const upper = ref.toUpperCase();
  const project = projects.find((candidate) => candidate.id === ref || candidate.key === upper);
  if (project === undefined) throw new NotFoundError();
  return project;
}

export function findStatus(project: Project, ref: string, path = "status"): Status {
  const status = byIdOrName(project.statuses, ref);
  if (status === undefined) throw invalid(path, `Project ${project.key} has no status "${ref}".`);
  return status;
}

export function findLabel(project: Project, ref: string, path = "label"): Label {
  const label = byIdOrName(project.labels, ref);
  if (label === undefined) throw invalid(path, `Project ${project.key} has no label "${ref}".`);
  return label;
}

export function findMilestone(
  milestones: readonly Milestone[],
  project: Project,
  ref: string,
  path = "milestone",
): Milestone {
  const inProject = milestones.filter((milestone) => milestone.projectId === project.id);
  const milestone = byIdOrName(inProject, ref);
  if (milestone === undefined) {
    throw invalid(path, `Project ${project.key} has no milestone "${ref}".`);
  }
  return milestone;
}

export function findTask(tasks: readonly Task[], key: string): Task {
  const task = tasks.find((candidate) => candidate.key === key);
  if (task === undefined) throw new NotFoundError();
  return task;
}

export function sortedStatuses(project: Project): Status[] {
  return [...project.statuses].sort((a, b) => a.position - b.position);
}

/** The first status, by position, in the backlog category, else in the todo category. */
export function inboxStatus(project: Project): Status | undefined {
  const ordered = sortedStatuses(project);
  for (const category of INBOX_STATUS_CATEGORIES) {
    const status = ordered.find((candidate) => candidate.category === category);
    if (status !== undefined) return status;
  }
  return undefined;
}

export function requireStatuses(project: Project, path: string): void {
  if (project.statuses.length === 0) {
    throw invalid(
      path,
      `Project ${project.key} has no statuses yet. Create one before adding tasks.`,
    );
  }
}

export function isClosed(category: StatusCategory): boolean {
  return CLOSED_STATUS_CATEGORIES.some((closed) => closed === category);
}

export function isDone(category: StatusCategory): boolean {
  return category === STATUS_CATEGORY.done;
}

export function isDoneTask(lookup: Lookup, task: Task): boolean {
  return lookup.status(task)?.category === STATUS_CATEGORY.done;
}

export interface Lookup {
  project(id: string): Project | undefined;
  status(task: Task): Status | undefined;
  milestone(id: string | null): Milestone | undefined;
  facts(task: Task): TaskFacts;
}

const UNKNOWN_STATUS = { name: "", category: STATUS_CATEGORY.backlog } as const;

export function lookupOf(snapshot: Pick<WorkSnapshot, "projects" | "milestones">): Lookup {
  const projects = new Map(snapshot.projects.map((project) => [project.id, project]));
  const milestones = new Map(snapshot.milestones.map((milestone) => [milestone.id, milestone]));
  const status = (task: Task) =>
    projects.get(task.projectId)?.statuses.find((candidate) => candidate.id === task.statusId);
  const milestone = (id: string | null) => (id === null ? undefined : milestones.get(id));

  function facts(task: Task): TaskFacts {
    const project = projects.get(task.projectId);
    const current = status(task) ?? UNKNOWN_STATUS;
    const labels = project?.labels.filter((label) => task.labelIds.includes(label.id)) ?? [];
    return {
      key: task.key,
      title: task.title,
      project: project?.key ?? "",
      status: current.name,
      category: current.category,
      priority: task.priority,
      due: task.due,
      assignee: task.assignee,
      owner: task.owner,
      labels: labels.map((label) => label.name),
      milestone: milestone(task.milestoneId)?.name ?? null,
      parent: task.parent,
      created: task.createdAt,
      updated: task.updatedAt,
    };
  }

  return { project: (id) => projects.get(id), status, milestone, facts };
}

export type Cell = string | string[] | null;

export function cellOf(facts: TaskFacts, field: TaskField): Cell {
  return facts[field];
}

export function milestoneProgress(tasks: readonly Task[], lookup: Lookup, milestoneId: string) {
  const inMilestone = tasks.filter((task) => task.milestoneId === milestoneId);
  const counted = inMilestone.filter(
    (task) => lookup.status(task)?.category !== STATUS_CATEGORY.canceled,
  );
  const done = counted.filter((task) =>
    isDone(lookup.status(task)?.category ?? STATUS_CATEGORY.backlog),
  );
  return { done: done.length, total: counted.length };
}
