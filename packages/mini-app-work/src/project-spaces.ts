import { ConflictError, NotFoundError } from "@anbase/errors";
import {
  bindOperation,
  type HostPortsByPermission,
  type SpaceInput,
  type SpaceRef,
} from "@khizana/host-sdk";
import { WORK_LIMITS } from "@khizana/shared/work";
import { audit } from "./effects";
import { AUDIT_KINDS, AUDIT_VERBS, type Project, WORK_PERMISSION } from "./model";
import { addProjectSpaceSpec, removeProjectSpaceSpec } from "./spec-structure";
import { optionalPort, requiredPort, storeOf, type WorkContext, type WorkOperation } from "./store";
import { findProject } from "./workspace";

type SpacesPort = HostPortsByPermission[typeof WORK_PERMISSION.spacesWrite];

async function trash(port: SpacesPort, ids: readonly string[]): Promise<void> {
  for (const id of ids) await port.remove(id);
}

export async function spacesOf(ctx: WorkContext, project: Project): Promise<SpaceRef[]> {
  const port = optionalPort(ctx, WORK_PERMISSION.spacesWrite);
  if (port === undefined) return [];
  const found = await Promise.all(project.spaceIds.map((id) => port.get(id)));
  return found.filter((space): space is SpaceRef => space !== null);
}

async function deadSpaceIds(ctx: WorkContext, project: Project): Promise<Set<string>> {
  const live = new Set((await spacesOf(ctx, project)).map((space) => space.id));
  return new Set(project.spaceIds.filter((id) => !live.has(id)));
}

export async function createSpaces(
  ctx: WorkContext,
  drafts: readonly SpaceInput[],
): Promise<SpaceRef[]> {
  if (drafts.length === 0) return [];
  const port = requiredPort(ctx, WORK_PERMISSION.spacesWrite);
  const created: SpaceRef[] = [];
  try {
    for (const draft of drafts) created.push(await port.create(draft));
  } catch (error) {
    await trash(
      port,
      created.map((space) => space.id),
    );
    throw error;
  }
  return created;
}

export async function discardSpaces(ctx: WorkContext, spaces: readonly SpaceRef[]): Promise<void> {
  if (spaces.length === 0) return;
  await trash(
    requiredPort(ctx, WORK_PERMISSION.spacesWrite),
    spaces.map((space) => space.id),
  );
}

export async function trashProjectSpaces(ctx: WorkContext, project: Project): Promise<number> {
  if (project.spaceIds.length === 0) return 0;
  await trash(requiredPort(ctx, WORK_PERMISSION.spacesWrite), project.spaceIds);
  return project.spaceIds.length;
}

export function createProjectSpaceOperations(): WorkOperation[] {
  const addProjectSpace = bindOperation(addProjectSpaceSpec, {
    async handle(ctx: WorkContext, { project: ref, ...draft }) {
      const store = storeOf(ctx);
      const project = findProject(await store.projects.all(), ref);
      const dead = await deadSpaceIds(ctx, project);
      if (project.spaceIds.length - dead.size >= WORK_LIMITS.spacesPerProject) {
        throw new ConflictError(
          `${project.key} already has ${WORK_LIMITS.spacesPerProject} spaces.`,
        );
      }
      const space = await requiredPort(ctx, WORK_PERMISSION.spacesWrite).create(draft);
      try {
        await store.projects.update(project.id, (fresh) => ({
          ...fresh,
          spaceIds: [...fresh.spaceIds.filter((id) => !dead.has(id)), space.id],
        }));
      } catch (error) {
        await discardSpaces(ctx, [space]);
        throw error;
      }
      await audit(
        ctx,
        AUDIT_VERBS.updated,
        { kind: AUDIT_KINDS.project, id: project.id },
        { key: project.key, spaceAdded: space.id, spacesPruned: dead.size },
      );
      return { space };
    },
  });

  const removeProjectSpace = bindOperation(removeProjectSpaceSpec, {
    async handle(ctx: WorkContext, input) {
      const store = storeOf(ctx);
      const project = findProject(await store.projects.all(), input.project);
      if (!project.spaceIds.includes(input.space)) throw new NotFoundError();
      const dead = await deadSpaceIds(ctx, project);
      await trash(requiredPort(ctx, WORK_PERMISSION.spacesWrite), [input.space]);
      await store.projects.update(project.id, (fresh) => ({
        ...fresh,
        spaceIds: fresh.spaceIds.filter((id) => id !== input.space && !dead.has(id)),
      }));
      await audit(
        ctx,
        AUDIT_VERBS.updated,
        { kind: AUDIT_KINDS.project, id: project.id },
        { key: project.key, spaceRemoved: input.space, spacesPruned: dead.size },
      );
      return { removed: true };
    },
  });

  return [addProjectSpace, removeProjectSpace];
}
