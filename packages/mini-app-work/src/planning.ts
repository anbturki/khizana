import { NotFoundError } from "@anbase/errors";
import { bindOperation } from "@khizana/host-sdk";
import { WORK_RESOURCE_KIND } from "@khizana/shared/work";
import { audit, tombstone } from "./effects";
import {
  AUDIT_KINDS,
  AUDIT_VERBS,
  DEFAULT_SORT,
  type Milestone,
  sameName,
  TASK_HISTORY_FIELD,
  type View,
} from "./model";
import {
  createMilestoneSpec,
  createViewSpec,
  deleteMilestoneSpec,
  deleteViewSpec,
  listMilestonesSpec,
  listViewsSpec,
  updateMilestoneSpec,
  updateViewSpec,
} from "./spec-structure";
import { newId, storeOf, type WorkContext, type WorkOperation } from "./store";
import { requireNameFree } from "./structure";
import { rewriteTasks } from "./task-cleanup";
import {
  findMilestone,
  findProject,
  loadSnapshot,
  lookupOf,
  milestoneProgress,
  type WorkSnapshot,
} from "./workspace";

export function milestoneViewOf(milestone: Milestone, snapshot: WorkSnapshot) {
  const lookup = lookupOf(snapshot);
  const { done, total } = milestoneProgress(snapshot.tasks, lookup, milestone.id);
  return {
    id: milestone.id,
    project: lookup.project(milestone.projectId)?.key ?? "",
    name: milestone.name,
    due: milestone.due,
    done,
    total,
    completed: milestone.completedAt !== null,
  };
}

export function findView(views: readonly View[], ref: string): View {
  const view =
    views.find((candidate) => candidate.id === ref) ??
    views.find((candidate) => sameName(candidate.name, ref));
  if (view === undefined) throw new NotFoundError();
  return view;
}

/** Dated milestones first, soonest first; undated ones after, by name. */
function compareMilestones(a: Milestone, b: Milestone): number {
  if (a.due === b.due) return a.name.localeCompare(b.name);
  if (a.due === null) return 1;
  if (b.due === null) return -1;
  return a.due.localeCompare(b.due);
}

function createMilestoneOperations(clock: () => Date): WorkOperation[] {
  const listMilestones = bindOperation(listMilestonesSpec, {
    async handle(ctx: WorkContext, input) {
      const snapshot = await loadSnapshot(storeOf(ctx));
      const projectId =
        input.project === undefined ? undefined : findProject(snapshot.projects, input.project).id;
      const milestones = snapshot.milestones
        .filter((milestone) => projectId === undefined || milestone.projectId === projectId)
        .sort(compareMilestones);
      return { milestones: milestones.map((milestone) => milestoneViewOf(milestone, snapshot)) };
    },
  });

  const createMilestone = bindOperation(createMilestoneSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const project = findProject(snapshot.projects, input.project);
      const siblings = snapshot.milestones.filter((other) => other.projectId === project.id);
      requireNameFree(siblings, input.name);
      const milestone: Milestone = {
        id: newId(),
        projectId: project.id,
        name: input.name,
        due: input.due ?? null,
        completedAt: null,
      };
      await store.milestones.create(milestone);
      await audit(
        ctx,
        AUDIT_VERBS.created,
        { kind: AUDIT_KINDS.milestone, id: milestone.id },
        {
          project: project.key,
          name: milestone.name,
        },
      );
      return {
        milestone: milestoneViewOf(milestone, {
          ...snapshot,
          milestones: [...snapshot.milestones, milestone],
        }),
      };
    },
  });

  const updateMilestone = bindOperation(updateMilestoneSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const project = findProject(snapshot.projects, input.project);
      const current = findMilestone(snapshot.milestones, project, input.milestone);
      if (input.name !== undefined) {
        const siblings = snapshot.milestones.filter((other) => other.projectId === project.id);
        requireNameFree(siblings, input.name, current.id);
      }
      const { after: milestone } = await store.milestones.update(current.id, (fresh) => ({
        ...fresh,
        name: input.name ?? fresh.name,
        due: input.due === undefined ? fresh.due : input.due,
      }));
      await audit(
        ctx,
        AUDIT_VERBS.updated,
        { kind: AUDIT_KINDS.milestone, id: milestone.id },
        {
          project: project.key,
          name: milestone.name,
        },
      );
      const milestones = snapshot.milestones.map((other) =>
        other.id === milestone.id ? milestone : other,
      );
      return { milestone: milestoneViewOf(milestone, { ...snapshot, milestones }) };
    },
  });

  const deleteMilestone = bindOperation(deleteMilestoneSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const snapshot = await loadSnapshot(store);
      const project = findProject(snapshot.projects, input.project);
      const milestone = findMilestone(snapshot.milestones, project, input.milestone);
      const inMilestone = snapshot.tasks.filter((task) => task.milestoneId === milestone.id);
      await rewriteTasks(
        ctx,
        store,
        inMilestone.map((task) => task.key),
        TASK_HISTORY_FIELD.milestone,
        (task) => (task.milestoneId === milestone.id ? { ...task, milestoneId: null } : task),
        clock().toISOString(),
      );
      const deleted = await store.milestones.remove(milestone.id);
      await tombstone(ctx, WORK_RESOURCE_KIND.milestone, milestone.id);
      await audit(
        ctx,
        AUDIT_VERBS.deleted,
        { kind: AUDIT_KINDS.milestone, id: milestone.id },
        {
          project: project.key,
          name: milestone.name,
        },
      );
      return { deleted };
    },
  });

  return [listMilestones, createMilestone, updateMilestone, deleteMilestone];
}

function createViewOperations(): WorkOperation[] {
  const listViews = bindOperation(listViewsSpec, {
    async handle(ctx: WorkContext) {
      const views = await storeOf(ctx).views.all();
      return { views: views.sort((a, b) => a.name.localeCompare(b.name)) };
    },
  });

  const createView = bindOperation(createViewSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      requireNameFree(await store.views.all(), input.name);
      const view: View = {
        id: newId(),
        name: input.name,
        kind: input.kind,
        filter: input.filter,
        sort: input.sort ?? DEFAULT_SORT,
        groupBy: input.groupBy,
      };
      await store.views.create(view);
      await audit(
        ctx,
        AUDIT_VERBS.created,
        { kind: AUDIT_KINDS.view, id: view.id },
        { name: view.name },
      );
      return { view };
    },
  });

  const updateView = bindOperation(updateViewSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const views = await store.views.all();
      const current = findView(views, input.view);
      if (input.name !== undefined) requireNameFree(views, input.name, current.id);
      const { after: view } = await store.views.update(current.id, (fresh) => ({
        id: fresh.id,
        name: input.name ?? fresh.name,
        kind: input.kind ?? fresh.kind,
        filter: input.filter ?? fresh.filter,
        sort: input.sort ?? fresh.sort,
        groupBy: input.groupBy === undefined ? fresh.groupBy : input.groupBy,
      }));
      await audit(
        ctx,
        AUDIT_VERBS.updated,
        { kind: AUDIT_KINDS.view, id: view.id },
        { name: view.name },
      );
      return { view };
    },
  });

  const deleteView = bindOperation(deleteViewSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const view = findView(await store.views.all(), input.view);
      const deleted = await store.views.remove(view.id);
      await audit(
        ctx,
        AUDIT_VERBS.deleted,
        { kind: AUDIT_KINDS.view, id: view.id },
        { name: view.name },
      );
      return { deleted };
    },
  });

  return [listViews, createView, updateView, deleteView];
}

export function createPlanningOperations(clock: () => Date): WorkOperation[] {
  return [...createMilestoneOperations(clock), ...createViewOperations()];
}
