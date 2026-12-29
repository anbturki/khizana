import {
  type AppResolveContext,
  type CardTone,
  RESOLVE_ACCESS,
  type ReferenceCard,
  type ReferenceResolver,
  type ResolveResult,
  type ResourceRef,
} from "@khizana/host-sdk";
import { type StatusCategory, WORK_RESOURCE_KIND } from "@khizana/shared/work";
import type { Project } from "./model";
import { resolverStore } from "./store";

const TONES: Record<StatusCategory, CardTone> = {
  backlog: "neutral",
  todo: "neutral",
  active: "info",
  done: "success",
  canceled: "neutral",
};

export function workHref(appId: string, kind: string, id: string): `/${string}` {
  return `/a/${appId}/${kind}s/${encodeURIComponent(id)}`;
}

type Store = ReturnType<typeof resolverStore>;

async function taskCard(appId: string, store: Store, projects: readonly Project[], id: string) {
  const task = (await store.tasks.find(id))?.value;
  if (task === undefined) return null;
  const project = projects.find((candidate) => candidate.id === task.projectId);
  const status = project?.statuses.find((candidate) => candidate.id === task.statusId);
  const card: ReferenceCard = {
    title: task.title,
    subtitle: task.key,
    iconKey: WORK_RESOURCE_KIND.task,
    status: status === undefined ? undefined : { label: status.name, tone: TONES[status.category] },
    href: workHref(appId, WORK_RESOURCE_KIND.task, task.key),
    updatedAt: task.updatedAt,
  };
  return card;
}

function projectCard(
  appId: string,
  projects: readonly Project[],
  id: string,
): ReferenceCard | null {
  const project = projects.find((candidate) => candidate.id === id);
  if (project === undefined) return null;
  return {
    title: project.name,
    subtitle: project.key,
    iconKey: WORK_RESOURCE_KIND.project,
    href: workHref(appId, WORK_RESOURCE_KIND.project, project.id),
  };
}

async function milestoneCard(
  appId: string,
  store: Store,
  projects: readonly Project[],
  id: string,
) {
  const milestone = (await store.milestones.find(id))?.value;
  if (milestone === undefined) return null;
  const project = projects.find((candidate) => candidate.id === milestone.projectId);
  const card: ReferenceCard = {
    title: milestone.name,
    subtitle: milestone.due ?? project?.key,
    iconKey: WORK_RESOURCE_KIND.milestone,
    href: workHref(appId, WORK_RESOURCE_KIND.milestone, milestone.id),
  };
  return card;
}

async function cardFor(
  appId: string,
  store: Store,
  projects: readonly Project[],
  ref: ResourceRef,
) {
  if (ref.app !== appId) return null;
  switch (ref.kind) {
    case WORK_RESOURCE_KIND.task:
      return taskCard(appId, store, projects, ref.id);
    case WORK_RESOURCE_KIND.project:
      return projectCard(appId, projects, ref.id);
    case WORK_RESOURCE_KIND.milestone:
      return milestoneCard(appId, store, projects, ref.id);
    default:
      return null;
  }
}

/** Reads only the caller's workspace records, so an id from another workspace is not found. */
export function createWorkResolver(appId: string): ReferenceResolver {
  return {
    async resolve(ctx: AppResolveContext, refs): Promise<readonly ResolveResult[]> {
      const store = resolverStore(ctx.records);
      const projects = await store.projects.all();
      return Promise.all(
        refs.map(async (ref): Promise<ResolveResult> => {
          const card = await cardFor(appId, store, projects, ref);
          if (card === null) return { ref, access: RESOLVE_ACCESS.notFound };
          return { ref, access: RESOLVE_ACCESS.granted, card };
        }),
      );
    },
  };
}
