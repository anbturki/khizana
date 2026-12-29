import { ConflictError } from "@anbase/errors";
import { bindOperation, type SpaceRef } from "@khizana/host-sdk";
import {
  DEFAULT_STATUSES,
  type StatusCategory,
  WORK_LIMITS,
  WORK_RESOURCE_KIND,
} from "@khizana/shared/work";
import { audit, publish, tombstone } from "./effects";
import {
  type Area,
  AUDIT_KINDS,
  AUDIT_VERBS,
  type Label,
  type Project,
  type Status,
  type StatusDraft,
  sameName,
  TASK_HISTORY_FIELD,
  WORK_EVENTS,
} from "./model";
import {
  createProjectSpaceOperations,
  createSpaces,
  discardSpaces,
  spacesOf,
  trashProjectSpaces,
} from "./project-spaces";
import {
  createAreaSpec,
  createLabelSpec,
  createProjectSpec,
  createStatusSpec,
  deleteAreaSpec,
  deleteLabelSpec,
  deleteProjectSpec,
  deleteStatusSpec,
  listAreasSpec,
  listProjectsSpec,
  updateAreaSpec,
  updateLabelSpec,
  updateProjectSpec,
  updateStatusSpec,
} from "./spec-structure";
import {
  type Change,
  claimProjectKey,
  inBatches,
  invalid,
  newId,
  storeOf,
  type WorkContext,
  type WorkOperation,
  type WorkStore,
} from "./store";
import { reindexTasks, removeTasks, rewriteTasks } from "./task-cleanup";
import { milestonesOf, settleMilestones } from "./task-rules";
import { checkNewTasks, insertTasks } from "./task-writes";
import {
  findArea,
  findLabel,
  findProject,
  findStatus,
  isClosed,
  isDone,
  loadSnapshot,
  lookupOf,
  sortedStatuses,
  type WorkSnapshot,
} from "./workspace";

interface Named {
  readonly id: string;
  readonly name: string;
}

export function requireNameFree(values: readonly Named[], name: string, exceptId?: string): void {
  const taken = values.some((value) => value.id !== exceptId && sameName(value.name, name));
  if (taken) throw new ConflictError(`"${name}" already exists.`);
}

export function projectViewOf(
  project: Project,
  snapshot: WorkSnapshot,
  spaces: readonly SpaceRef[] = [],
) {
  const lookup = lookupOf(snapshot);
  const area = snapshot.areas.find((candidate) => candidate.id === project.areaId) ?? null;
  const open = snapshot.tasks.filter((task) => {
    const category = lookup.status(task)?.category;
    return task.projectId === project.id && category !== undefined && !isClosed(category);
  });
  return {
    id: project.id,
    key: project.key,
    name: project.name,
    area,
    statuses: sortedStatuses(project),
    labels: [...project.labels].sort((a, b) => a.name.localeCompare(b.name)),
    spaces: [...spaces],
    openTasks: open.length,
  };
}

async function projectResult(ctx: WorkContext, store: WorkStore, project: Project) {
  const snapshot = await loadSnapshot(store);
  return { project: projectViewOf(project, snapshot, await spacesOf(ctx, project)) };
}

/** Places a status at a position and numbers the rest from zero, keeping their order. */
function placeStatus(statuses: readonly Status[], status: Status, position?: number): Status[] {
  const others = [...statuses]
    .filter((candidate) => candidate.id !== status.id)
    .sort((a, b) => a.position - b.position);
  const at = Math.min(position ?? others.length, others.length);
  others.splice(at, 0, status);
  return others.map((candidate, index) => ({ ...candidate, position: index }));
}

async function auditProjectPart(
  ctx: WorkContext,
  verb: string,
  kind: string,
  project: Project,
  part: Named,
): Promise<void> {
  await audit(ctx, verb, { kind, id: part.id }, { project: project.key, name: part.name });
}

function createAreaOperations(): WorkOperation[] {
  const listAreas = bindOperation(listAreasSpec, {
    async handle(ctx: WorkContext) {
      const areas = await storeOf(ctx).areas.all();
      return { areas: areas.sort((a, b) => a.name.localeCompare(b.name)) };
    },
  });

  const createArea = bindOperation(createAreaSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      requireNameFree(await store.areas.all(), input.name);
      const area: Area = { id: newId(), name: input.name };
      await store.areas.create(area);
      await audit(
        ctx,
        AUDIT_VERBS.created,
        { kind: AUDIT_KINDS.area, id: area.id },
        { name: area.name },
      );
      return { area };
    },
  });

  const updateArea = bindOperation(updateAreaSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const areas = await store.areas.all();
      const current = findArea(areas, input.area);
      requireNameFree(areas, input.name, current.id);
      const { after: area } = await store.areas.update(current.id, (fresh) => ({
        ...fresh,
        name: input.name,
      }));
      await audit(
        ctx,
        AUDIT_VERBS.updated,
        { kind: AUDIT_KINDS.area, id: area.id },
        { name: area.name },
      );
      return { area };
    },
  });

  const deleteArea = bindOperation(deleteAreaSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const area = findArea(await store.areas.all(), input.area);
      const inArea = (await store.projects.all()).filter((project) => project.areaId === area.id);
      await inBatches(inArea, async (project) => {
        await store.projects.update(project.id, (fresh) =>
          fresh.areaId === area.id ? { ...fresh, areaId: null } : fresh,
        );
      });
      const deleted = await store.areas.remove(area.id);
      await audit(
        ctx,
        AUDIT_VERBS.deleted,
        { kind: AUDIT_KINDS.area, id: area.id },
        { name: area.name },
      );
      return { deleted };
    },
  });

  return [listAreas, createArea, updateArea, deleteArea];
}

function createProjectOperations(clock: () => Date): WorkOperation[] {
  const listProjects = bindOperation(listProjectsSpec, {
    async handle(ctx: WorkContext) {
      const snapshot = await loadSnapshot(storeOf(ctx));
      const projects = [...snapshot.projects].sort((a, b) => a.key.localeCompare(b.key));
      const views = await Promise.all(
        projects.map(async (project) =>
          projectViewOf(project, snapshot, await spacesOf(ctx, project)),
        ),
      );
      return { projects: views };
    },
  });

  const createProject = bindOperation(createProjectSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const projects = await store.projects.all();
      if (projects.some((project) => project.key === input.key)) {
        throw new ConflictError(`Project key ${input.key} is taken.`);
      }
      const areaId =
        input.area === undefined ? null : findArea(await store.areas.all(), input.area).id;
      const project: Project = {
        id: newId(),
        key: input.key,
        name: input.name,
        areaId,
        nextNumber: 1,
        statuses: initialStatuses(input.statuses ?? DEFAULT_STATUSES),
        labels: [],
        spaceIds: [],
        createdAt: clock().toISOString(),
      };
      const now = clock().toISOString();
      const starters = (input.tasks ?? []).map((task) => ({ ...task, project: project.key }));
      const snapshot = await loadSnapshot(store);
      await checkNewTasks(
        ctx,
        { ...snapshot, projects: [...snapshot.projects, project] },
        starters,
        now,
      );
      const spaces = await createSpaces(ctx, input.spaces ?? []);
      const stored: Project = { ...project, spaceIds: spaces.map((space) => space.id) };
      try {
        await claimProjectKey(store, { key: stored.key, projectId: stored.id });
        await store.projects.create(stored);
      } catch (error) {
        await discardSpaces(ctx, spaces);
        throw error;
      }
      await audit(
        ctx,
        AUDIT_VERBS.created,
        { kind: AUDIT_KINDS.project, id: stored.id },
        {
          key: stored.key,
          name: stored.name,
          statuses: stored.statuses.map((status) => status.name),
          spaces: stored.spaceIds,
        },
      );
      const tasks = await insertTasks(ctx, store, await loadSnapshot(store), starters, now);
      const { project: view } = await projectResult(ctx, store, stored);
      return { project: view, keys: tasks.map((task) => task.key) };
    },
  });

  const updateProject = bindOperation(updateProjectSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const current = findProject(await store.projects.all(), input.project);
      const areaId = await areaIdFor(store, input.area, current.areaId);
      const { after: project } = await store.projects.update(current.id, (fresh) => ({
        ...fresh,
        name: input.name ?? fresh.name,
        areaId,
      }));
      await audit(
        ctx,
        AUDIT_VERBS.updated,
        { kind: AUDIT_KINDS.project, id: project.id },
        {
          key: project.key,
        },
      );
      return projectResult(ctx, store, project);
    },
  });

  const deleteProject = bindOperation(deleteProjectSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const project = findProject(snapshot.projects, input.project);
      const keys = new Set(
        snapshot.tasks.filter((task) => task.projectId === project.id).map((task) => task.key),
      );
      const milestones = snapshot.milestones.filter(
        (milestone) => milestone.projectId === project.id,
      );
      const spacesTrashed = await trashProjectSpaces(ctx, project);
      const removed: string[] = [];
      let deleted = false;
      try {
        await removeTasks(ctx, store, snapshot.tasks, keys, removed);
        await inBatches(milestones, async (milestone) => {
          await store.milestones.remove(milestone.id);
          await tombstone(ctx, WORK_RESOURCE_KIND.milestone, milestone.id);
        });
        deleted = await store.projects.remove(project.id);
        await store.projectKeys.remove(project.key);
        await tombstone(ctx, WORK_RESOURCE_KIND.project, project.id);
      } finally {
        await audit(
          ctx,
          AUDIT_VERBS.deleted,
          { kind: AUDIT_KINDS.project, id: project.id },
          {
            key: project.key,
            deleted,
            tasksDeleted: removed.length,
            spacesTrashed,
          },
        );
      }
      return { deleted, tasksDeleted: removed.length, spacesTrashed };
    },
  });

  return [listProjects, createProject, updateProject, deleteProject];
}

async function areaIdFor(
  store: WorkStore,
  area: string | null | undefined,
  current: string | null,
): Promise<string | null> {
  if (area === undefined) return current;
  if (area === null) return null;
  return findArea(await store.areas.all(), area).id;
}

function initialStatuses(drafts: readonly StatusDraft[]): Status[] {
  const statuses: Status[] = [];
  for (const [position, draft] of drafts.entries()) {
    if (statuses.some((status) => sameName(status.name, draft.name))) {
      throw invalid(`statuses.${position}.name`, `"${draft.name}" is listed twice.`);
    }
    statuses.push({ id: newId(), name: draft.name, category: draft.category, position });
  }
  return statuses;
}

function withStatus(current: Project, name: string, category: StatusCategory, position?: number) {
  requireNameFree(current.statuses, name);
  if (current.statuses.length >= WORK_LIMITS.statusesPerProject) {
    throw invalid("name", `A project has at most ${WORK_LIMITS.statusesPerProject} statuses.`);
  }
  const status: Status = { id: newId(), name, category, position: 0 };
  return { ...current, statuses: placeStatus(current.statuses, status, position) };
}

/** A status that moves into or out of done completes or reopens its tasks. */
async function settleStatusTasks(
  ctx: WorkContext,
  store: WorkStore,
  change: Change<Project>,
  statusId: string,
  now: string,
): Promise<void> {
  const category = (project: Project) =>
    project.statuses.find((status) => status.id === statusId)?.category;
  const before = category(change.before);
  const after = category(change.after);
  if (before === undefined || after === undefined || before === after) return;
  const tasks = (await store.tasks.all()).filter((task) => task.statusId === statusId);
  const doneNow = isDone(after);
  const rewritten = await rewriteTasks(
    ctx,
    store,
    tasks.map((task) => task.key),
    TASK_HISTORY_FIELD.status,
    (task) => {
      if (task.statusId !== statusId) return task;
      const completedAt = doneNow ? (task.completedAt ?? now) : null;
      return completedAt === task.completedAt ? task : { ...task, completedAt };
    },
    now,
  );
  const completed = rewritten.filter((task) => task.completedAt !== null);
  if (doneNow && completed.length > 0) {
    const keys = completed.map((task) => task.key);
    await publish(ctx, WORK_EVENTS.taskCompleted, undefined, { keys });
  }
  await settleMilestones(ctx, store, milestonesOf(tasks), now);
}

function createStatusOperations(clock: () => Date): WorkOperation[] {
  const createStatus = bindOperation(createStatusSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const found = findProject(await store.projects.all(), input.project);
      const { after: project } = await store.projects.update(found.id, (current) =>
        withStatus(current, input.name, input.category, input.position),
      );
      const status = findStatus(project, input.name);
      await auditProjectPart(ctx, AUDIT_VERBS.created, AUDIT_KINDS.status, project, status);
      return projectResult(ctx, store, project);
    },
  });

  const updateStatus = bindOperation(updateStatusSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const found = findProject(await store.projects.all(), input.project);
      const statusId = findStatus(found, input.status).id;
      const change = await store.projects.update(found.id, (current) => {
        const existing = findStatus(current, statusId);
        if (input.name !== undefined) requireNameFree(current.statuses, input.name, statusId);
        const status: Status = {
          ...existing,
          name: input.name ?? existing.name,
          category: input.category ?? existing.category,
        };
        const position = input.position ?? existing.position;
        return { ...current, statuses: placeStatus(current.statuses, status, position) };
      });
      const project = change.after;
      const status = findStatus(project, statusId);
      await auditProjectPart(ctx, AUDIT_VERBS.updated, AUDIT_KINDS.status, project, status);
      await settleStatusTasks(ctx, store, change, statusId, clock().toISOString());
      return projectResult(ctx, store, project);
    },
  });

  const deleteStatus = bindOperation(deleteStatusSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const found = findProject(await store.projects.all(), input.project);
      const status = findStatus(found, input.status);
      const used = (await store.tasks.all()).some((task) => task.statusId === status.id);
      if (used) throw new ConflictError(`Tasks still use "${status.name}". Move them first.`);
      const { after: project } = await store.projects.update(found.id, (current) => {
        const remaining = current.statuses.filter((candidate) => candidate.id !== status.id);
        const statuses = sortedStatuses({ ...current, statuses: remaining }).map(
          (candidate, index) => ({ ...candidate, position: index }),
        );
        return { ...current, statuses };
      });
      await auditProjectPart(ctx, AUDIT_VERBS.deleted, AUDIT_KINDS.status, project, status);
      return projectResult(ctx, store, project);
    },
  });

  return [createStatus, updateStatus, deleteStatus];
}

function createLabelOperations(clock: () => Date): WorkOperation[] {
  const createLabel = bindOperation(createLabelSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const found = findProject(await store.projects.all(), input.project);
      const label: Label = { id: newId(), name: input.name };
      const { after: project } = await store.projects.update(found.id, (current) => {
        requireNameFree(current.labels, input.name);
        if (current.labels.length >= WORK_LIMITS.labelsPerProject) {
          throw invalid("name", `A project has at most ${WORK_LIMITS.labelsPerProject} labels.`);
        }
        return { ...current, labels: [...current.labels, label] };
      });
      await auditProjectPart(ctx, AUDIT_VERBS.created, AUDIT_KINDS.label, project, label);
      return projectResult(ctx, store, project);
    },
  });

  const updateLabel = bindOperation(updateLabelSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const found = findProject(await store.projects.all(), input.project);
      const labelId = findLabel(found, input.label).id;
      const label: Label = { id: labelId, name: input.name };
      const { after: project } = await store.projects.update(found.id, (current) => {
        findLabel(current, labelId);
        requireNameFree(current.labels, input.name, labelId);
        const labels = current.labels.map((candidate) =>
          candidate.id === labelId ? label : candidate,
        );
        return { ...current, labels };
      });
      await auditProjectPart(ctx, AUDIT_VERBS.updated, AUDIT_KINDS.label, project, label);
      const tagged = (await store.tasks.all()).filter((task) => task.labelIds.includes(labelId));
      await reindexTasks(ctx, store, tagged);
      return projectResult(ctx, store, project);
    },
  });

  const deleteLabel = bindOperation(deleteLabelSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const found = findProject(await store.projects.all(), input.project);
      const label = findLabel(found, input.label);
      const tagged = (await store.tasks.all()).filter((task) => task.labelIds.includes(label.id));
      await rewriteTasks(
        ctx,
        store,
        tagged.map((task) => task.key),
        TASK_HISTORY_FIELD.labels,
        (task) =>
          task.labelIds.includes(label.id)
            ? { ...task, labelIds: task.labelIds.filter((id) => id !== label.id) }
            : task,
        clock().toISOString(),
      );
      const { after: project } = await store.projects.update(found.id, (current) => ({
        ...current,
        labels: current.labels.filter((other) => other.id !== label.id),
      }));
      await auditProjectPart(ctx, AUDIT_VERBS.deleted, AUDIT_KINDS.label, project, label);
      return projectResult(ctx, store, project);
    },
  });

  return [createLabel, updateLabel, deleteLabel];
}

export function createStructureOperations(clock: () => Date): WorkOperation[] {
  return [
    ...createAreaOperations(),
    ...createProjectOperations(clock),
    ...createProjectSpaceOperations(),
    ...createStatusOperations(clock),
    ...createLabelOperations(clock),
  ];
}
