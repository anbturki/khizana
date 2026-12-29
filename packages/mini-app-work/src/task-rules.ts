import { UnprocessableError } from "@anbase/errors";
import {
  ASSIGNEE_ME,
  DEFAULT_PRIORITY,
  type Priority,
  TASK_LINK_KIND,
  type TaskLinkKind,
  WORK_RESOURCE_KIND,
} from "@khizana/shared/work";
import { publish } from "./effects";
import { AUDIT_VERBS, type Project, type Status, type Task, taskKey, WORK_EVENTS } from "./model";
import { invalid, type WorkContext, type WorkStore } from "./store";
import {
  findLabel,
  findMilestone,
  findStatus,
  inboxStatus,
  loadSnapshot,
  lookupOf,
  milestoneProgress,
  requireStatuses,
  sortedStatuses,
  type WorkSnapshot,
} from "./workspace";

export interface NewTaskInput {
  readonly project: string;
  readonly title: string;
  readonly status?: string;
  readonly priority?: Priority;
  readonly due?: string;
  readonly assignee?: string;
  readonly parent?: string;
  readonly labels?: readonly string[];
  readonly milestone?: string;
}

export interface Draft {
  readonly project: Project;
  readonly task: Omit<Task, "key">;
}

export function projectByKey(snapshot: WorkSnapshot, key: string, path: string): Project {
  const project = snapshot.projects.find((candidate) => candidate.key === key);
  if (project === undefined) throw invalid(path, `There is no project ${key}.`);
  return project;
}

export function requireTaskKey(snapshot: WorkSnapshot, key: string, path: string): void {
  if (!snapshot.tasks.some((task) => task.key === key)) {
    throw invalid(path, `There is no task ${key}.`);
  }
}

function defaultStatus(project: Project): Status {
  const [first] = sortedStatuses(project);
  const status = inboxStatus(project) ?? first;
  if (status === undefined) throw invalid("status", `Project ${project.key} has no statuses.`);
  return status;
}

export function labelIdsFor(project: Project, names: readonly string[], path: string): string[] {
  return [...new Set(names.map((name, index) => findLabel(project, name, `${path}.${index}`).id))];
}

export function draftTask(
  snapshot: WorkSnapshot,
  input: NewTaskInput,
  path: string,
  owner: string,
  now: string,
): Draft {
  const project = projectByKey(snapshot, input.project, `${path}.project`);
  requireStatuses(project, `${path}.project`);
  const status =
    input.status === undefined
      ? defaultStatus(project)
      : findStatus(project, input.status, `${path}.status`);
  if (input.parent !== undefined) requireTaskKey(snapshot, input.parent, `${path}.parent`);
  const milestone =
    input.milestone === undefined
      ? null
      : findMilestone(snapshot.milestones, project, input.milestone, `${path}.milestone`);
  const task: Omit<Task, "key"> = {
    projectId: project.id,
    title: input.title,
    statusId: status.id,
    priority: input.priority ?? DEFAULT_PRIORITY,
    due: input.due ?? null,
    assignee: input.assignee === undefined ? null : assigneeOf(input.assignee, owner),
    owner,
    parent: input.parent ?? null,
    links: [],
    labelIds: labelIdsFor(project, input.labels ?? [], `${path}.labels`),
    milestoneId: milestone?.id ?? null,
    bodyPageId: null,
    bodyLinkId: null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    history: [{ at: now, by: owner, fields: [AUDIT_VERBS.created] }],
  };
  return { project, task };
}

/**
 * Gives each draft the next free number of its project, skipping keys already taken (a task
 * moved in from elsewhere keeps its old key), and reserves the numbers on the project first.
 * Numbers only ever grow, so a deleted task's key is never given out again.
 */
export async function allocateKeys(
  store: WorkStore,
  snapshot: WorkSnapshot,
  drafts: readonly Draft[],
): Promise<Task[]> {
  const allocated = snapshot.tasks.map((task) => task.key);
  const tasks: Task[] = [];
  const indexed = drafts.map((draft, index) => ({ draft, index }));
  for (const [projectId, group] of Map.groupBy(indexed, (entry) => entry.draft.project.id)) {
    await store.projects.update(projectId, (project) => {
      const taken = new Set(allocated);
      let number = project.nextNumber;
      for (const { draft, index } of group) {
        while (taken.has(taskKey(project.key, number))) number += 1;
        const key = taskKey(project.key, number);
        taken.add(key);
        tasks[index] = { ...draft.task, key };
        number += 1;
      }
      return { ...project, nextNumber: number };
    });
    allocated.push(...group.map(({ index }) => tasks[index]?.key ?? ""));
  }
  return tasks;
}

/** Follows parent pointers from `start`; true when they reach `key`. */
export function wouldNest(tasks: ReadonlyMap<string, Task>, key: string, start: string): boolean {
  const seen = new Set<string>();
  let current: string | null = start;
  while (current !== null && !seen.has(current)) {
    if (current === key) return true;
    seen.add(current);
    current = tasks.get(current)?.parent ?? null;
  }
  return false;
}

/** True when `from` already waits on `to`, directly or through other blocked-by links. */
export function waitsOn(tasks: readonly Task[], from: string, to: string): boolean {
  const byKey = new Map(tasks.map((task) => [task.key, task]));
  const pending = [from];
  const seen = new Set<string>();
  while (pending.length > 0) {
    const current = pending.pop() ?? "";
    if (current === to) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    const blockers = byKey
      .get(current)
      ?.links.filter((link) => link.kind === TASK_LINK_KIND.blockedBy);
    pending.push(...(blockers ?? []).map((link) => link.key));
  }
  return false;
}

export function linksViewOf(task: Task, tasks: readonly Task[]) {
  const own = (kind: TaskLinkKind) =>
    task.links.filter((link) => link.kind === kind).map((link) => link.key);
  const pointingHere = (kind: TaskLinkKind) =>
    tasks
      .filter((other) => other.links.some((link) => link.kind === kind && link.key === task.key))
      .map((other) => other.key);
  return {
    blockedBy: own(TASK_LINK_KIND.blockedBy),
    blocks: pointingHere(TASK_LINK_KIND.blockedBy),
    relates: [
      ...new Set([...own(TASK_LINK_KIND.relates), ...pointingHere(TASK_LINK_KIND.relates)]),
    ],
  };
}

export function milestonesOf(tasks: readonly Task[]): Set<string> {
  return new Set(tasks.flatMap((task) => (task.milestoneId === null ? [] : [task.milestoneId])));
}

/** Marks milestones complete when every counted task is done, and reopens them when that stops being true. */
export async function settleMilestones(
  ctx: WorkContext,
  store: WorkStore,
  milestoneIds: ReadonlySet<string>,
  now: string,
): Promise<void> {
  if (milestoneIds.size === 0) return;
  const snapshot = await loadSnapshot(store);
  const lookup = lookupOf(snapshot);
  for (const milestone of snapshot.milestones) {
    if (!milestoneIds.has(milestone.id)) continue;
    const { done, total } = milestoneProgress(snapshot.tasks, lookup, milestone.id);
    const complete = total > 0 && done === total;
    const { before, after } = await store.milestones.update(milestone.id, (current) => {
      const wasComplete = current.completedAt !== null;
      if (complete === wasComplete) return current;
      return { ...current, completedAt: complete ? now : null };
    });
    const completedNow = before.completedAt === null && after.completedAt !== null;
    if (!completedNow) continue;
    await publish(
      ctx,
      WORK_EVENTS.milestoneCompleted,
      { kind: WORK_RESOURCE_KIND.milestone, id: milestone.id },
      {
        milestoneId: milestone.id,
        name: milestone.name,
        total,
      },
    );
  }
}

/** "me" names the caller. */
export function assigneeOf(assignee: string, actor: string): string {
  return assignee === ASSIGNEE_ME ? actor : assignee;
}

export interface Assignment {
  readonly path: string;
  readonly userId: string;
}

export function notMemberMessage(userId: string): string {
  return `${userId} is not a member of this workspace.`;
}

export async function nonMembers(
  ctx: WorkContext,
  userIds: Iterable<string>,
): Promise<ReadonlySet<string>> {
  const distinct = [...new Set(userIds)];
  const answers = await Promise.all(distinct.map((userId) => ctx.members.isMember(userId)));
  return new Set(distinct.filter((_, index) => answers[index] === false));
}

export async function requireMembers(
  ctx: WorkContext,
  assignments: readonly Assignment[],
): Promise<void> {
  const outside = await nonMembers(
    ctx,
    assignments.map((assignment) => assignment.userId),
  );
  const issues = assignments
    .filter((assignment) => outside.has(assignment.userId))
    .map((assignment) => ({ path: assignment.path, message: notMemberMessage(assignment.userId) }));
  if (issues.length > 0) throw new UnprocessableError(issues);
}
