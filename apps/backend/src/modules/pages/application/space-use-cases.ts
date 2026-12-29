import { NotFoundError } from "@anbase/errors";
import {
  DEFAULT_MINI_APP_ACCENT,
  DEFAULT_PAGE_KIND,
  emptyPageDoc,
  isMiniAppAccent,
  type MiniAppAccent,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { SPACE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import {
  auditDepsOf,
  type PageUseCaseDeps,
  readAccess,
  type SpaceView,
  toSpaceView,
  type WorkspaceCall,
  writeAccess,
} from "./page-deps";
import { snapshot } from "./page-history";
import {
  authorOf,
  changedFields,
  checkedIcon,
  checkedSpaceName,
  createdStamp,
  invalid,
  isLive,
  isPageId,
  requireId,
  requirePageRoom,
  spaceTarget,
  updatedStamp,
} from "./page-rules";
import type { PageRepository, SpacePatch } from "./page-store";
import { trashPageTree } from "./page-tree-use-cases";
import { createPinUseCases } from "./pin-use-cases";
import { lockedPage } from "./tree-locks";

export interface CreateSpaceInput {
  readonly name: string;
  readonly icon?: string | null;
  readonly accent?: string;
  /** The mini-app that owns the space; only that app may change or remove it through its port. */
  readonly ownerApp?: string;
}

export interface UpdateSpaceInput {
  readonly name?: string;
  readonly icon?: string | null;
  readonly accent?: string;
  /** A live page of this space the space opens on; null opens the root page. */
  readonly landingPageId?: string | null;
}

const ROOT_POSITION = 0;
const NOT_A_LANDING_PAGE = "Pick a page of this space that is not in the trash.";

async function checkLandingPage(
  pages: PageRepository,
  workspaceId: string,
  spaceId: string,
  landingPageId: string | null | undefined,
): Promise<void> {
  if (landingPageId === undefined || landingPageId === null) return;
  const [page] = await pages.findNodes(workspaceId, [landingPageId]);
  const usable = page !== undefined && page.spaceId === spaceId && isLive(page);
  if (!usable) throw invalid("landingPageId", NOT_A_LANDING_PAGE);
}

function checkedLandingId(raw: string | null): string | null {
  if (raw === null) return null;
  if (!isPageId(raw)) throw invalid("landingPageId", NOT_A_LANDING_PAGE);
  return raw;
}

function checkedAccent(raw: string): MiniAppAccent {
  if (!isMiniAppAccent(raw)) throw invalid("accent", "Not one of the accent tones.");
  return raw;
}

function spacePatch(input: UpdateSpaceInput): SpacePatch {
  return {
    name: input.name === undefined ? undefined : checkedSpaceName(input.name),
    icon: input.icon === undefined ? undefined : checkedIcon(input.icon),
    accent: input.accent === undefined ? undefined : checkedAccent(input.accent),
    landingPageId:
      input.landingPageId === undefined ? undefined : checkedLandingId(input.landingPageId),
  };
}

/** A space is a root page with a name, icon and accent; creating one makes exactly one empty page. */
export function createSpaceUseCases(deps: PageUseCaseDeps) {
  const { pages } = deps;
  const auditDeps = auditDepsOf(deps);

  async function listSpaces(ctx: CallContext): Promise<readonly SpaceView[]> {
    await readAccess(deps, ctx);
    return (await pages.listLiveSpaces(ctx.workspaceId)).map(toSpaceView);
  }

  async function getSpace(ctx: CallContext, id: string): Promise<SpaceView> {
    await readAccess(deps, ctx);
    const space = await pages.findSpace(ctx.workspaceId, requireId(id));
    if (space === null) throw new NotFoundError();
    return toSpaceView(space);
  }

  async function createSpace(ctx: CallContext, input: CreateSpaceInput): Promise<SpaceView> {
    await writeAccess(deps, ctx);
    const name = checkedSpaceName(input.name);
    const icon = checkedIcon(input.icon ?? null);
    const accent = checkedAccent(input.accent ?? DEFAULT_MINI_APP_ACCENT);
    const id = deps.newId();
    const rootPageId = deps.newId();
    const author = authorOf(ctx.actor);
    const call: WorkspaceCall = ctx;
    const created = await runAudited(auditDeps, call, {
      action: SPACE_AUDIT_ACTIONS.created,
      app: PLATFORM_APP,
      target: spaceTarget(id),
      async run(tx) {
        const { workspaceId } = ctx;
        requirePageRoom(await tx.pages.countLive(workspaceId), 1);
        const space = await tx.pages.insertSpace({
          id,
          workspaceId,
          rootPageId,
          name,
          icon,
          accent,
          ownerApp: input.ownerApp ?? null,
        });
        const root = await tx.pages.insertPage({
          id: rootPageId,
          workspaceId,
          spaceId: id,
          parentId: null,
          position: ROOT_POSITION,
          title: name,
          icon,
          kind: DEFAULT_PAGE_KIND,
          doc: emptyPageDoc(),
          ...createdStamp(author),
        });
        await snapshot(tx.pages, root, author, deps.now());
        return changed({ space: toSpaceView(space), root }, { summary: { rootPageId } });
      },
    });
    await deps.derived.saved(ctx, created.root);
    return created.space;
  }

  async function updateSpace(
    ctx: CallContext,
    id: string,
    input: UpdateSpaceInput,
  ): Promise<SpaceView> {
    await writeAccess(deps, ctx);
    const spaceId = requireId(id);
    const patch = spacePatch(input);
    const call: WorkspaceCall = ctx;
    const result = await runAudited(auditDeps, call, {
      action: SPACE_AUDIT_ACTIONS.updated,
      app: PLATFORM_APP,
      target: spaceTarget(spaceId),
      async run(tx) {
        const current = await tx.pages.findSpace(ctx.workspaceId, spaceId);
        if (current === null) throw new NotFoundError();
        await checkLandingPage(tx.pages, ctx.workspaceId, spaceId, patch.landingPageId);
        const fields = changedFields(patch);
        if (fields.length === 0) return unchanged({ space: toSpaceView(current), root: null });
        const now = deps.now();
        const updated = await tx.pages.updateSpace(ctx.workspaceId, spaceId, patch, now);
        if (updated === null) throw new NotFoundError();
        const root =
          patch.name === undefined
            ? null
            : await tx.pages.updatePage(ctx.workspaceId, updated.rootPageId, {
                title: patch.name,
                ...updatedStamp(authorOf(ctx.actor)),
                updatedAt: now,
              });
        return changed({ space: toSpaceView(updated), root }, { summary: { fields } });
      },
    });
    if (result.root !== null) await deps.derived.saved(ctx, result.root);
    return result.space;
  }

  /** Moves the space's whole page tree to the trash; restoring its root page brings it back. */
  async function deleteSpace(ctx: CallContext, id: string): Promise<SpaceView> {
    await writeAccess(deps, ctx);
    const spaceId = requireId(id);
    const { workspaceId } = ctx;
    const call: WorkspaceCall = ctx;
    const result = await runAudited(auditDeps, call, {
      action: SPACE_AUDIT_ACTIONS.deleted,
      app: PLATFORM_APP,
      target: spaceTarget(spaceId),
      async run(tx) {
        const space = await tx.pages.findSpace(workspaceId, spaceId);
        if (space === null) throw new NotFoundError();
        const { rootPageId } = space;
        const root = await lockedPage(tx.pages, workspaceId, rootPageId);
        const ids = await trashPageTree(tx.pages, workspaceId, root, deps.now());
        const view = toSpaceView(space);
        if (ids.length === 0) return unchanged({ space: view, ids });
        return changed({ space: view, ids }, { summary: { rootPageId, pages: ids.length } });
      },
    });
    await deps.derived.archived(ctx, result.ids);
    return result.space;
  }

  return {
    listSpaces,
    getSpace,
    createSpace,
    updateSpace,
    deleteSpace,
    ...createPinUseCases(deps),
  };
}

export type SpaceUseCases = ReturnType<typeof createSpaceUseCases>;
