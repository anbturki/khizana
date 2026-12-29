import { ConflictError, NotFoundError } from "@anbase/errors";
import {
  bindOperation,
  type MiniAppReferenceWriter,
  PAGE_RESOURCE_KIND,
  PLATFORM_APP,
} from "@khizana/host-sdk";
import {
  type Priority,
  TASK_LINK_KIND,
  type TaskLinkKind,
  WORK_LIMITS,
  WORK_RESOURCE_KIND,
} from "@khizana/shared/work";
import { actorOf, audit, indexTask, publish, withHistory } from "./effects";
import {
  AUDIT_KINDS,
  AUDIT_VERBS,
  BODY_LINK_KIND,
  type Project,
  sameName,
  TASK_HISTORY_FIELD,
  type Task,
  WORK_EVENTS,
  WORK_PERMISSION,
  workSettingsSchema,
} from "./model";
import {
  captureTaskSpec,
  createTasksSpec,
  deleteTasksSpec,
  linkTasksSpec,
  unlinkTasksSpec,
  updateTasksSpec,
} from "./spec-tasks";
import {
  type Change,
  inBatches,
  invalid,
  requiredPort,
  requireRoomFor,
  sameValue,
  storeOf,
  type WorkContext,
  type WorkOperation,
  type WorkStore,
} from "./store";
import { removeTasks } from "./task-cleanup";
import {
  type Assignment,
  allocateKeys,
  assigneeOf,
  type Draft,
  draftTask,
  labelIdsFor,
  linksViewOf,
  milestonesOf,
  type NewTaskInput,
  projectByKey,
  requireMembers,
  requireTaskKey,
  settleMilestones,
  waitsOn,
  wouldNest,
} from "./task-rules";
import {
  findMilestone,
  findStatus,
  findTask,
  inboxStatus,
  isDoneTask,
  type Lookup,
  loadSnapshot,
  lookupOf,
  requireStatuses,
  type WorkSnapshot,
} from "./workspace";

export interface TaskPatch {
  readonly title?: string;
  readonly status?: string;
  readonly priority?: Priority;
  readonly due?: string | null;
  readonly assignee?: string | null;
  readonly project?: string;
  readonly parent?: string | null;
  readonly labels?: readonly string[];
  readonly addLabels?: readonly string[];
  readonly removeLabels?: readonly string[];
  readonly milestone?: string | null;
  readonly bodyPage?: string | null;
}

type BodyFields = Pick<Task, "bodyPageId" | "bodyLinkId">;

function batchTarget(keys: readonly string[]) {
  const [first = ""] = keys;
  return { kind: AUDIT_KINDS.task, id: first };
}

const LABEL_PATCHES = ["labels", "addLabels", "removeLabels"] as const;
const PATH = { tasks: "tasks", keys: "keys", patch: "patch", project: "project" } as const;

function completedAtFor(
  lookup: Lookup,
  before: Task | null,
  after: Task,
  now: string,
): string | null {
  if (!isDoneTask(lookup, after)) return null;
  const doneBefore = before !== null && isDoneTask(lookup, before);
  return doneBefore ? before.completedAt : now;
}

function only<T>(items: readonly T[]): T {
  const [item] = items;
  if (item === undefined || items.length !== 1) throw new Error("expected exactly one item");
  return item;
}

/** Names of the patch's fields, with the three label edits reported as one. */
function patchedFields(patch: TaskPatch): string[] {
  const named = Object.entries(patch)
    .filter(([, value]) => value !== undefined)
    .map(([field]) =>
      LABEL_PATCHES.some((label) => label === field) ? TASK_HISTORY_FIELD.labels : field,
    );
  return [...new Set(named)];
}

function movedStatus(target: Project, lookup: Lookup, task: Task, path: string) {
  requireStatuses(target, path);
  const category = lookup.status(task)?.category;
  const sameCategory = target.statuses.find((status) => status.category === category);
  return sameCategory ?? inboxStatus(target) ?? target.statuses[0];
}

function nextLabels(target: Project, current: Project, task: Task, patch: TaskPatch, path: string) {
  const carried =
    target.id === current.id
      ? task.labelIds
      : current.labels
          .filter((label) => task.labelIds.includes(label.id))
          .flatMap((label) => target.labels.filter((other) => sameName(other.name, label.name)))
          .map((label) => label.id);
  const base =
    patch.labels === undefined ? carried : labelIdsFor(target, patch.labels, `${path}.labels`);
  const added = labelIdsFor(target, patch.addLabels ?? [], `${path}.addLabels`);
  const removing = patch.removeLabels ?? [];
  const removed = new Set(
    target.labels
      .filter((label) => removing.some((name) => sameName(name, label.name)))
      .map((label) => label.id),
  );
  const labelIds = [...new Set([...base, ...added])].filter((id) => !removed.has(id));
  if (labelIds.length > WORK_LIMITS.labelsPerTask) {
    throw invalid(
      `${path}.addLabels`,
      `${task.key} would have ${labelIds.length} labels; a task has at most ${WORK_LIMITS.labelsPerTask}.`,
    );
  }
  return labelIds;
}

function nextMilestone(
  snapshot: WorkSnapshot,
  target: Project,
  task: Task,
  patch: TaskPatch,
  path: string,
): string | null {
  if (patch.milestone === null) return null;
  if (patch.milestone !== undefined) {
    return findMilestone(snapshot.milestones, target, patch.milestone, `${path}.milestone`).id;
  }
  return target.id === task.projectId ? task.milestoneId : null;
}

function nextParent(
  snapshot: WorkSnapshot,
  byKey: ReadonlyMap<string, Task>,
  task: Task,
  patch: TaskPatch,
  path: string,
): string | null {
  if (patch.parent === undefined) return task.parent;
  if (patch.parent === null) return null;
  requireTaskKey(snapshot, patch.parent, `${path}.parent`);
  if (wouldNest(byKey, task.key, patch.parent)) {
    throw invalid(
      `${path}.parent`,
      `${patch.parent} cannot be the parent of ${task.key}: that makes a loop.`,
    );
  }
  return patch.parent;
}

function nextAssignee(task: Task, patch: TaskPatch, actor: string): string | null {
  if (patch.assignee === undefined) return task.assignee;
  if (patch.assignee === null) return null;
  return assigneeOf(patch.assignee, actor);
}

/** The task after the patch, before its body page link, history and timestamps. */
function patched(
  snapshot: WorkSnapshot,
  byKey: ReadonlyMap<string, Task>,
  task: Task,
  patch: TaskPatch,
  actor: string,
): Task {
  const lookup = lookupOf(snapshot);
  const path = PATH.patch;
  const current = lookup.project(task.projectId);
  if (current === undefined) throw invalid(PATH.keys, `${task.key} has no project.`);
  const target =
    patch.project === undefined
      ? current
      : projectByKey(snapshot, patch.project, `${path}.project`);
  const moved = target.id !== current.id;
  const status =
    patch.status === undefined ? undefined : findStatus(target, patch.status, `${path}.status`);
  const statusId =
    status?.id ??
    (moved ? movedStatus(target, lookup, task, `${path}.project`)?.id : task.statusId);
  if (statusId === undefined)
    throw invalid(`${path}.status`, `Project ${target.key} has no statuses.`);
  return {
    ...task,
    projectId: target.id,
    title: patch.title ?? task.title,
    statusId,
    priority: patch.priority ?? task.priority,
    due: patch.due === undefined ? task.due : patch.due,
    assignee: nextAssignee(task, patch, actor),
    parent: nextParent(snapshot, byKey, task, patch, path),
    labelIds: nextLabels(target, current, task, patch, path),
    milestoneId: nextMilestone(snapshot, target, task, patch, path),
  };
}

/** A link that is already gone counts as detached. */
async function detach(references: MiniAppReferenceWriter, linkId: string): Promise<void> {
  try {
    await references.unlink(linkId);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
  }
}

/**
 * Moves a task's description link to another page. The link kind allows one page per task, so the
 * old link goes first; a link made for a save that then fails is taken back.
 */
async function relinkBody(
  ctx: WorkContext,
  task: Task,
  pageId: string | null,
  save: (body: BodyFields) => Promise<void>,
): Promise<void> {
  const references = requiredPort(ctx, WORK_PERMISSION.referencesWrite);
  if (task.bodyLinkId !== null) await detach(references, task.bodyLinkId);
  if (pageId === null) {
    await save({ bodyPageId: null, bodyLinkId: null });
    return;
  }
  const link = await references.link({
    from: { kind: WORK_RESOURCE_KIND.task, id: task.key },
    to: { app: PLATFORM_APP, kind: PAGE_RESOURCE_KIND, id: pageId },
    kind: BODY_LINK_KIND,
  });
  try {
    await save({ bodyPageId: pageId, bodyLinkId: link.id });
  } catch (error) {
    await detach(references, link.id);
    throw error;
  }
}

async function reportCreated(
  ctx: WorkContext,
  store: WorkStore,
  created: readonly Task[],
  now: string,
): Promise<void> {
  if (created.length === 0) return;
  const keys = created.map((task) => task.key);
  await audit(ctx, AUDIT_VERBS.created, batchTarget(keys), { keys, count: keys.length });
  await publish(ctx, WORK_EVENTS.taskCreated, undefined, { keys });
  const completed = created.filter((task) => task.completedAt !== null).map((task) => task.key);
  if (completed.length > 0)
    await publish(ctx, WORK_EVENTS.taskCompleted, undefined, { keys: completed });
  await settleMilestones(ctx, store, milestonesOf(created), now);
}

function draftAssignments(drafts: readonly Draft[]): Assignment[] {
  return drafts.flatMap(({ task }, index) => {
    if (task.assignee === null) return [];
    return [{ path: `${PATH.tasks}.${index}.assignee`, userId: task.assignee }];
  });
}

export async function checkNewTasks(
  ctx: WorkContext,
  snapshot: WorkSnapshot,
  inputs: readonly NewTaskInput[],
  now: string,
): Promise<Draft[]> {
  const owner = actorOf(ctx);
  const drafts = inputs.map((input, index) =>
    draftTask(snapshot, input, `${PATH.tasks}.${index}`, owner, now),
  );
  await requireMembers(ctx, draftAssignments(drafts));
  return drafts;
}

export async function insertTasks(
  ctx: WorkContext,
  store: WorkStore,
  snapshot: WorkSnapshot,
  inputs: readonly NewTaskInput[],
  now: string,
): Promise<Task[]> {
  const drafts = await checkNewTasks(ctx, snapshot, inputs, now);
  if (drafts.length > 1) await requireRoomFor(store, drafts.length, PATH.tasks);
  const tasks = await allocateKeys(store, snapshot, drafts);
  const after = { ...snapshot, tasks: [...snapshot.tasks, ...tasks] };
  const lookup = lookupOf(after);
  const settled = tasks.map((task) => ({
    ...task,
    completedAt: completedAtFor(lookup, null, task, now),
  }));
  const stored = new Set<string>();
  try {
    await inBatches(settled, async (task) => {
      await store.tasks.create(task);
      stored.add(task.key);
      await indexTask(ctx, lookup.facts(task), now);
    });
  } finally {
    const created = settled.filter((task) => stored.has(task.key));
    await reportCreated(ctx, store, created, now);
  }
  return settled;
}

function captureProjectOf(
  ctx: WorkContext,
  snapshot: WorkSnapshot,
  named: string | undefined,
): Project {
  if (named !== undefined) return projectByKey(snapshot, named, PATH.project);
  const configured = workSettingsSchema.parse(ctx.settings).captureProject;
  const fromSettings = snapshot.projects.find((project) => project.key === configured);
  if (fromSettings !== undefined) return fromSettings;
  const [oldest] = [...snapshot.projects].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (oldest === undefined) {
    throw invalid(
      PATH.project,
      "There is no project yet. Create one in work first; captured tasks go to its inbox.",
    );
  }
  return oldest;
}

interface UpdateRun {
  readonly ctx: WorkContext;
  readonly store: WorkStore;
  readonly snapshot: WorkSnapshot;
  readonly patch: TaskPatch;
  readonly now: string;
}

function patcher(run: UpdateRun) {
  const { snapshot, patch, now } = run;
  const actor = actorOf(run.ctx);
  const byKey = new Map(snapshot.tasks.map((task) => [task.key, task]));
  const lookup = lookupOf(snapshot);
  const fields = patchedFields(patch);
  return (current: Task, body?: BodyFields): Task => {
    const draft = { ...patched(snapshot, byKey, current, patch, actor), ...body };
    if (sameValue(draft, current)) return current;
    const completedAt = completedAtFor(lookup, current, draft, now);
    return withHistory({ ...draft, updatedAt: now, completedAt }, { at: now, by: actor, fields });
  };
}

type Patcher = ReturnType<typeof patcher>;

async function updateOne(run: UpdateRun, apply: Patcher, before: Task): Promise<Change<Task>> {
  const pageId = run.patch.bodyPage;
  const save = (body?: BodyFields) =>
    run.store.tasks.update(before.key, (current) => apply(current, body));
  if (pageId === undefined || pageId === before.bodyPageId) return save();
  let change: Change<Task> = { before, after: before };
  await relinkBody(run.ctx, before, pageId, async (body) => {
    change = await save(body);
  });
  return change;
}

async function reportUpdated(
  run: UpdateRun,
  befores: readonly Task[],
  changes: readonly Change<Task>[],
): Promise<void> {
  if (changes.length === 0) return;
  const { ctx, now } = run;
  const keys = changes.map((change) => change.after.key);
  const fields = patchedFields(run.patch);
  await audit(ctx, AUDIT_VERBS.updated, batchTarget(keys), { keys, fields });
  await publish(ctx, WORK_EVENTS.taskUpdated, undefined, { keys, fields });
  const newlyDone = changes
    .filter((change) => change.before.completedAt === null && change.after.completedAt !== null)
    .map((change) => change.after.key);
  if (newlyDone.length > 0)
    await publish(ctx, WORK_EVENTS.taskCompleted, undefined, { keys: newlyDone });
  const afters = changes.map((change) => change.after);
  const touched = new Set([...milestonesOf(befores), ...milestonesOf(afters)]);
  await settleMilestones(ctx, run.store, touched, now);
}

function createTaskWriteOperations(clock: () => Date): WorkOperation[] {
  const createTasks = bindOperation(createTasksSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const tasks = await insertTasks(
        ctx,
        store,
        await loadSnapshot(store),
        input.tasks,
        clock().toISOString(),
      );
      return { keys: tasks.map((task) => task.key) };
    },
  });

  const captureTask = bindOperation(captureTaskSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const project = captureProjectOf(ctx, snapshot, input.project);
      const now = clock().toISOString();
      const created = await insertTasks(
        ctx,
        store,
        snapshot,
        [{ project: project.key, title: input.title }],
        now,
      );
      const task = only(created);
      const status = findStatus(project, task.statusId);
      return { key: task.key, project: project.key, status: status.name };
    },
    parseTelegram: (text) => ({ title: text.trim() }),
    formatTelegram: (output) => `Captured ${output.key} in ${output.project} (${output.status}).`,
  });

  const updateTasks = bindOperation(updateTasksSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const run: UpdateRun = {
        ctx,
        store,
        snapshot,
        patch: input.patch,
        now: clock().toISOString(),
      };
      const befores = [...new Set(input.keys)].map((key) => findTask(snapshot.tasks, key));
      const apply = patcher(run);
      // Every task is checked before the first write, so an invalid one stores nothing.
      for (const before of befores) apply(before);
      const { assignee } = input.patch;
      if (typeof assignee === "string") {
        const userId = assigneeOf(assignee, actorOf(ctx));
        await requireMembers(ctx, [{ path: `${PATH.patch}.assignee`, userId }]);
      }
      const lookup = lookupOf(snapshot);
      const changes = new Map<string, Change<Task>>();
      const inOrder = () => befores.flatMap((before) => changes.get(before.key) ?? []);
      try {
        await inBatches(befores, async (before) => {
          const change = await updateOne(run, apply, before);
          if (sameValue(change.before, change.after)) return;
          changes.set(before.key, change);
          await indexTask(ctx, lookup.facts(change.after), run.now);
        });
      } finally {
        await reportUpdated(run, befores, inOrder());
      }
      const keys = inOrder().map((change) => change.after.key);
      return { keys, changed: keys.length };
    },
  });

  const deleteTasks = bindOperation(deleteTasksSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const doomed = [...new Set(input.keys)].map((key) => findTask(snapshot.tasks, key));
      const keys = new Set(doomed.map((task) => task.key));
      const removed: string[] = [];
      try {
        await removeTasks(ctx, store, snapshot.tasks, keys, removed);
      } finally {
        const gone = [...keys].filter((key) => removed.includes(key));
        if (gone.length > 0) {
          await audit(ctx, AUDIT_VERBS.deleted, batchTarget(gone), {
            keys: gone,
            count: gone.length,
          });
        }
        await settleMilestones(ctx, store, milestonesOf(doomed), clock().toISOString());
      }
      return { deleted: removed.length };
    },
  });

  return [createTasks, captureTask, updateTasks, deleteTasks];
}

function withLink(task: Task, kind: TaskLinkKind, target: string): Task {
  const present = task.links.some((link) => link.kind === kind && link.key === target);
  if (present) return task;
  if (task.links.length >= WORK_LIMITS.linksPerTask) {
    throw invalid("target", `${task.key} already has ${WORK_LIMITS.linksPerTask} links.`);
  }
  return { ...task, links: [...task.links, { kind, key: target }] };
}

function withoutLink(task: Task, kind: TaskLinkKind, target: string): Task {
  const links = task.links.filter((link) => !(link.kind === kind && link.key === target));
  return links.length === task.links.length ? task : { ...task, links };
}

function createLinkOperations(clock: () => Date): WorkOperation[] {
  const linkTasks = bindOperation(linkTasksSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const task = findTask(snapshot.tasks, input.key);
      const target = findTask(snapshot.tasks, input.target);
      if (task.key === target.key) throw invalid("target", "A task cannot link to itself.");
      const loops =
        input.kind === TASK_LINK_KIND.blockedBy && waitsOn(snapshot.tasks, target.key, task.key);
      if (loops) throw new ConflictError(`${target.key} already waits on ${task.key}.`);
      const linkedBack =
        input.kind === TASK_LINK_KIND.relates &&
        target.links.some((link) => link.kind === input.kind && link.key === task.key);
      const now = clock().toISOString();
      const { after } = await store.tasks.update(task.key, (current) => {
        const next = linkedBack ? current : withLink(current, input.kind, target.key);
        return next === current ? current : { ...next, updatedAt: now };
      });
      await audit(
        ctx,
        AUDIT_VERBS.linked,
        { kind: AUDIT_KINDS.task, id: task.key },
        {
          kind: input.kind,
          target: target.key,
        },
      );
      const tasks = snapshot.tasks.map((other) => (other.key === after.key ? after : other));
      return { key: task.key, links: linksViewOf(after, tasks) };
    },
  });

  const unlinkTasks = bindOperation(unlinkTasksSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const task = findTask(snapshot.tasks, input.key);
      const target = findTask(snapshot.tasks, input.target);
      const now = clock().toISOString();
      const sides: [Task, Task][] =
        input.kind === TASK_LINK_KIND.relates
          ? [
              [task, target],
              [target, task],
            ]
          : [[task, target]];
      const updated = new Map<string, Task>();
      for (const [from, to] of sides) {
        const { after } = await store.tasks.update(from.key, (current) => {
          const next = withoutLink(current, input.kind, to.key);
          return next === current ? current : { ...next, updatedAt: now };
        });
        updated.set(after.key, after);
      }
      await audit(
        ctx,
        AUDIT_VERBS.unlinked,
        { kind: AUDIT_KINDS.task, id: task.key },
        {
          kind: input.kind,
          target: target.key,
        },
      );
      const tasks = snapshot.tasks.map((other) => updated.get(other.key) ?? other);
      return { key: task.key, links: linksViewOf(updated.get(task.key) ?? task, tasks) };
    },
  });

  return [linkTasks, unlinkTasks];
}

export function createTaskOperations(clock: () => Date): WorkOperation[] {
  return [...createTaskWriteOperations(clock), ...createLinkOperations(clock)];
}
