import { NotFoundError } from "@anbase/errors";
import { PLATFORM_APP } from "@khizana/shared/host";
import { PAGE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import {
  auditDepsOf,
  loadPageView,
  type PageUseCaseDeps,
  type PageView,
  toPageView,
  type WorkspaceCall,
  writeAccess,
} from "./page-deps";
import {
  insertAt,
  invalidMove,
  isLive,
  liveChildren,
  pageArchived,
  pageTarget,
  parentArchived,
  requireId,
  requirePageRoom,
  sameOrder,
  subtree,
} from "./page-rules";
import type { PagePlacement, PageRepository, StoredPage } from "./page-store";
import { lockedPage, lockedPages } from "./tree-locks";

export interface MovePageInput {
  readonly parentId: string;
  /** Index among the new parent's live children; past the end appends. */
  readonly position?: number;
}

async function findLivePage(
  pages: PageRepository,
  workspaceId: string,
  id: string,
): Promise<StoredPage> {
  const page = await pages.findPage(workspaceId, id);
  if (page === null) throw new NotFoundError();
  if (!isLive(page)) throw pageArchived();
  return page;
}

async function bodiesOf(
  pages: PageRepository,
  workspaceId: string,
  ids: readonly string[],
): Promise<StoredPage[]> {
  return [...(await pages.findPages(workspaceId, ids))];
}

/** Trashes a live page and its live descendants; returns the ids trashed, none if already trashed. */
export async function trashPageTree(
  pages: PageRepository,
  workspaceId: string,
  page: StoredPage,
  now: Date,
): Promise<string[]> {
  if (!isLive(page)) return [];
  const tree = await pages.listTree(workspaceId, page.spaceId);
  const ids = subtree(tree, page.id)
    .filter(isLive)
    .map((node) => node.id);
  await pages.setDeletedAt(workspaceId, ids, now);
  await pages.clearLandingPages(workspaceId, ids);
  return ids;
}

/** Move, reorder, archive and restore: each acts on a whole subtree in one transaction. */
export function createPageTreeUseCases(deps: PageUseCaseDeps) {
  const auditDeps = auditDepsOf(deps);

  async function movePage(ctx: CallContext, id: string, input: MovePageInput): Promise<PageView> {
    await writeAccess(deps, ctx);
    const pageId = requireId(id);
    const parentId = requireId(input.parentId);
    const { workspaceId } = ctx;
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: PAGE_AUDIT_ACTIONS.moved,
      app: PLATFORM_APP,
      target: pageTarget(pageId),
      async run(tx) {
        const [page, parent] = await lockedPages(tx.pages, workspaceId, [pageId, parentId]);
        if (page === undefined || parent === undefined) throw new NotFoundError();
        if (!isLive(page)) throw pageArchived();
        if (page.parentId === null) throw invalidMove("A space's root page cannot move.");
        if (!isLive(parent)) throw parentArchived();
        const sourceTree = await tx.pages.listTree(workspaceId, page.spaceId);
        const moving = subtree(sourceTree, pageId);
        if (moving.some((node) => node.id === parent.id)) {
          throw invalidMove("A page cannot move under itself.");
        }
        const crossesSpaces = parent.spaceId !== page.spaceId;
        const targetTree = crossesSpaces
          ? await tx.pages.listTree(workspaceId, parent.spaceId)
          : sourceTree;
        const siblings = liveChildren(targetTree, parent.id);
        const order = insertAt(siblings, pageId, input.position);
        const sameParent = page.parentId === parent.id;
        if (
          sameParent &&
          sameOrder(
            order,
            siblings.map((node) => node.id),
          )
        ) {
          return unchanged(toPageView(page, sourceTree));
        }
        const placed: PagePlacement[] = order.map((siblingId, position) => ({
          id: siblingId,
          spaceId: parent.spaceId,
          parentId: parent.id,
          position,
        }));
        const carried: PagePlacement[] = crossesSpaces
          ? moving.slice(1).map(({ id: nodeId, parentId: nodeParent, position }) => ({
              id: nodeId,
              spaceId: parent.spaceId,
              parentId: nodeParent,
              position,
            }))
          : [];
        await tx.pages.place(workspaceId, [...placed, ...carried]);
        if (crossesSpaces) {
          await tx.pages.clearLandingPages(
            workspaceId,
            moving.map((node) => node.id),
          );
        }
        const moved = await findLivePage(tx.pages, workspaceId, pageId);
        return changed(await loadPageView(tx.pages, moved), {
          action: sameParent ? PAGE_AUDIT_ACTIONS.reordered : PAGE_AUDIT_ACTIONS.moved,
          summary: {
            fromParentId: page.parentId,
            toParentId: parent.id,
            position: order.indexOf(pageId),
          },
        });
      },
    });
  }

  async function archivePage(ctx: CallContext, id: string): Promise<PageView> {
    await writeAccess(deps, ctx);
    const pageId = requireId(id);
    const { workspaceId } = ctx;
    const call: WorkspaceCall = ctx;
    const result = await runAudited(auditDeps, call, {
      action: PAGE_AUDIT_ACTIONS.archived,
      app: PLATFORM_APP,
      target: pageTarget(pageId),
      async run(tx) {
        const page = await lockedPage(tx.pages, workspaceId, pageId);
        const ids = await trashPageTree(tx.pages, workspaceId, page, deps.now());
        if (ids.length === 0) {
          const tree = await tx.pages.listTree(workspaceId, page.spaceId);
          return unchanged({ view: toPageView(page, tree), ids });
        }
        const archived = await tx.pages.findPage(workspaceId, pageId);
        if (archived === null) throw new NotFoundError();
        const view = await loadPageView(tx.pages, archived);
        return changed({ view, ids }, { summary: { pages: ids.length } });
      },
    });
    await deps.derived.archived(ctx, result.ids);
    return result.view;
  }

  async function restorePage(ctx: CallContext, id: string): Promise<PageView> {
    await writeAccess(deps, ctx);
    const pageId = requireId(id);
    const { workspaceId } = ctx;
    const call: WorkspaceCall = ctx;
    const result = await runAudited(auditDeps, call, {
      action: PAGE_AUDIT_ACTIONS.restored,
      app: PLATFORM_APP,
      target: pageTarget(pageId),
      async run(tx) {
        const page = await lockedPage(tx.pages, workspaceId, pageId);
        const tree = await tx.pages.listTree(workspaceId, page.spaceId);
        const archivedAt = page.deletedAt?.getTime();
        if (archivedAt === undefined) {
          return unchanged({ view: toPageView(page, tree), restored: [] });
        }
        if (page.parentId !== null) {
          const parent = await tx.pages.findPage(workspaceId, page.parentId);
          if (parent === null || !isLive(parent)) throw parentArchived();
        }
        const ids = subtree(tree, pageId)
          .filter((node) => node.deletedAt?.getTime() === archivedAt)
          .map((node) => node.id);
        requirePageRoom(await tx.pages.countLive(workspaceId), ids.length);
        await tx.pages.setDeletedAt(workspaceId, ids, null);
        const view = await loadPageView(
          tx.pages,
          await findLivePage(tx.pages, workspaceId, pageId),
        );
        const restored = await bodiesOf(tx.pages, workspaceId, ids);
        return changed({ view, restored }, { summary: { pages: ids.length } });
      },
    });
    await deps.derived.restored(ctx, result.restored);
    return result.view;
  }

  return { movePage, archivePage, restorePage };
}
