import { NotFoundError } from "@anbase/errors";
import { DEFAULT_PAGE_KIND, PAGE_LIMITS, type PageKind, PLATFORM_APP } from "@khizana/shared/host";
import { PAGE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import { createCanvasUseCases } from "./canvas-use-cases";
import { requireEmbedTargets } from "./embed-rules";
import { createEmbedUseCases } from "./embed-use-cases";
import { createPageBatchUseCases } from "./page-batch-use-cases";
import {
  auditDepsOf,
  loadPageView,
  type PageTreeItem,
  type PageUseCaseDeps,
  type PageView,
  readAccess,
  toTreeItem,
  type WorkspaceCall,
  writeAccess,
} from "./page-deps";
import { createPageFindingUseCases } from "./page-finding-use-cases";
import { snapshot } from "./page-history";
import { createPageHistoryUseCases } from "./page-history-use-cases";
import { type BodyInput, docOf, kindAdapter, sentBody } from "./page-kinds/resolve-kind";
import { createPageMarkdownUseCases } from "./page-markdown-use-cases";
import { createPageReadingUseCases } from "./page-reading-use-cases";
import {
  authorOf,
  changedFields,
  checkedContent,
  checkedIcon,
  checkedTitle,
  createdStamp,
  insertAt,
  invalid,
  isLive,
  liveChildren,
  pageArchived,
  pageTarget,
  parentArchived,
  requireId,
  requirePageRoom,
  updatedStamp,
  versionConflict,
} from "./page-rules";
import type { PageContentPatch, PageNode, StoredPage } from "./page-store";
import { createPageTreeUseCases } from "./page-tree-use-cases";
import { lockedPage } from "./tree-locks";

export interface CreatePageInput extends BodyInput {
  /** Set only by a batch that links its pages to each other before they exist. */
  readonly id?: string;
  readonly parentId: string;
  readonly title?: string;
  readonly icon?: string | null;
  readonly kind?: PageKind;
  readonly position?: number;
}

export interface UpdatePageInput extends BodyInput {
  readonly title?: string;
  readonly icon?: string | null;
  /** The `docVersion` the edit started from; required with a body. */
  readonly docVersion?: number;
}

type ContentChanges = Omit<PageContentPatch, "updatedBy" | "updatedAgent" | "updatedAt">;
type FieldChanges = Omit<ContentChanges, "doc">;

function requireDocVersion({ doc, content, docVersion }: UpdatePageInput): void {
  const bodySent = doc !== undefined || content !== undefined;
  if (bodySent && docVersion === undefined) {
    throw invalid("docVersion", "Send the docVersion the edit started from.");
  }
}

function fieldChanges(input: UpdatePageInput): FieldChanges {
  return {
    title: input.title === undefined ? undefined : checkedTitle(input.title),
    icon: input.icon === undefined ? undefined : checkedIcon(input.icon),
  };
}

/** Pages archived on their own, not swept in with an archived parent. */
function topmostArchived(nodes: readonly PageNode[]): PageNode[] {
  const archivedAt = new Map(nodes.map((node) => [node.id, node.deletedAt?.getTime()]));
  return nodes.filter((node) => {
    if (node.parentId === null) return true;
    return archivedAt.get(node.parentId) !== node.deletedAt?.getTime();
  });
}

/** Pages of a workspace: one editor document per page, in a tree under each space's root page. */
export function createPageUseCases(deps: PageUseCaseDeps) {
  const { pages } = deps;
  const auditDeps = auditDepsOf(deps);

  /** The body checked against the page's own kind, which never changes after create. */
  function docChange(page: StoredPage, input: UpdatePageInput): ContentChanges["doc"] {
    const sent = sentBody(page.kind, input);
    if (sent === undefined || input.docVersion === undefined) return undefined;
    const body = checkedContent(kindAdapter(deps.kinds, page.kind), sent);
    return { body, expectedDocVersion: input.docVersion };
  }

  async function getPage(ctx: CallContext, id: string): Promise<PageView> {
    await readAccess(deps, ctx);
    const page = await pages.findPage(ctx.workspaceId, requireId(id));
    if (page === null) throw new NotFoundError();
    return loadPageView(pages, page);
  }

  async function listPages(ctx: CallContext, spaceId: string): Promise<readonly PageTreeItem[]> {
    await readAccess(deps, ctx);
    const space = await pages.findSpace(ctx.workspaceId, requireId(spaceId));
    if (space === null) throw new NotFoundError();
    const tree = await pages.listTree(ctx.workspaceId, space.id);
    return tree.filter(isLive).map(toTreeItem);
  }

  async function listTrash(ctx: CallContext): Promise<readonly PageTreeItem[]> {
    await readAccess(deps, ctx);
    const archived = await pages.listArchived(ctx.workspaceId, PAGE_LIMITS.trashListMax);
    return topmostArchived(archived).map(toTreeItem);
  }

  async function createPage(ctx: CallContext, input: CreatePageInput): Promise<PageView> {
    await writeAccess(deps, ctx);
    const parentId = requireId(input.parentId);
    const title = checkedTitle(input.title ?? "");
    const icon = checkedIcon(input.icon ?? null);
    const kind = input.kind ?? DEFAULT_PAGE_KIND;
    const adapter = kindAdapter(deps.kinds, kind);
    const doc = checkedContent(adapter, sentBody(kind, input) ?? adapter.emptyContent());
    const id = input.id ?? deps.newId();
    const author = authorOf(ctx.actor);
    const call: WorkspaceCall = ctx;
    const created = await runAudited(auditDeps, call, {
      action: PAGE_AUDIT_ACTIONS.created,
      app: PLATFORM_APP,
      target: pageTarget(id),
      async run(tx) {
        const parent = await lockedPage(tx.pages, ctx.workspaceId, parentId);
        if (!isLive(parent)) throw parentArchived();
        requirePageRoom(await tx.pages.countLive(ctx.workspaceId), 1);
        await requireEmbedTargets(tx.pages, {
          workspaceId: ctx.workspaceId,
          pageId: id,
          next: docOf({ kind, doc }),
          before: null,
        });
        const tree = await tx.pages.listTree(ctx.workspaceId, parent.spaceId);
        const order = insertAt(liveChildren(tree, parent.id), id, input.position);
        const inserted = await tx.pages.insertPage({
          id,
          workspaceId: ctx.workspaceId,
          spaceId: parent.spaceId,
          parentId: parent.id,
          position: order.indexOf(id),
          title,
          icon,
          kind,
          doc,
          ...createdStamp(author),
        });
        await snapshot(tx.pages, inserted, author, deps.now());
        await tx.pages.place(
          ctx.workspaceId,
          order.map((pageId, position) => ({
            id: pageId,
            spaceId: parent.spaceId,
            parentId: parent.id,
            position,
          })),
        );
        return changed(await loadPageView(tx.pages, inserted), {
          summary: { spaceId: parent.spaceId, parentId: parent.id, kind },
        });
      },
    });
    await deps.derived.saved(ctx, created);
    return created;
  }

  async function updatePage(
    ctx: CallContext,
    id: string,
    input: UpdatePageInput,
  ): Promise<PageView> {
    await writeAccess(deps, ctx);
    const pageId = requireId(id);
    requireDocVersion(input);
    const fieldEdits = fieldChanges(input);
    const author = authorOf(ctx.actor);
    const call: WorkspaceCall = ctx;
    const saved = await runAudited(auditDeps, call, {
      action: PAGE_AUDIT_ACTIONS.updated,
      app: PLATFORM_APP,
      target: pageTarget(pageId),
      async run(tx) {
        const current = await tx.pages.findPage(ctx.workspaceId, pageId);
        if (current === null) throw new NotFoundError();
        if (!isLive(current)) throw pageArchived();
        const changes: ContentChanges = { ...fieldEdits, doc: docChange(current, input) };
        const fields = changedFields(changes);
        if (fields.length === 0) return unchanged(await loadPageView(tx.pages, current));
        if (changes.doc !== undefined) {
          await requireEmbedTargets(tx.pages, {
            workspaceId: ctx.workspaceId,
            pageId,
            next: docOf({ kind: current.kind, doc: changes.doc.body }),
            before: docOf(current),
          });
        }
        const updated = await tx.pages.updatePage(ctx.workspaceId, pageId, {
          ...changes,
          ...updatedStamp(author),
          updatedAt: deps.now(),
        });
        if (updated === null) {
          const latest = await tx.pages.findPage(ctx.workspaceId, pageId);
          throw versionConflict(latest?.docVersion ?? current.docVersion);
        }
        if (changes.title !== undefined && updated.parentId === null && changes.title !== "") {
          await tx.pages.updateSpace(
            ctx.workspaceId,
            updated.spaceId,
            { name: changes.title },
            deps.now(),
          );
        }
        if (changes.doc !== undefined) {
          await snapshot(tx.pages, updated, author, deps.now());
        }
        return changed(await loadPageView(tx.pages, updated), {
          summary: { fields, docVersion: updated.docVersion },
        });
      },
    });
    await deps.derived.saved(ctx, saved);
    return saved;
  }

  /** A whole new content for a page, saved over the version read now unless one is named. */
  async function replaceContent(
    ctx: CallContext,
    id: string,
    input: { readonly content: unknown; readonly docVersion?: number },
  ): Promise<PageView> {
    const page = await getPage(ctx, id);
    const docVersion = input.docVersion ?? page.docVersion;
    return updatePage(ctx, page.id, { content: input.content, docVersion });
  }

  const embeds = createEmbedUseCases(deps, { getPage });

  return {
    getPage,
    getPageWithEmbeds: embeds.getPageWithEmbeds,
    resolveEmbed: embeds.resolveEmbed,
    listPages,
    listTrash,
    createPage,
    updatePage,
    replaceContent,
    ...createPageTreeUseCases(deps),
    ...createPageMarkdownUseCases(deps, { getPage, createPage, updatePage }),
    ...createPageBatchUseCases(deps, { getPage, createPage, updatePage }),
    ...createPageReadingUseCases(deps, { getPage, embedSummaries: embeds.embedSummaries }),
    ...createCanvasUseCases(deps, { getPage, updatePage }),
    ...createPageFindingUseCases(deps),
    ...createPageHistoryUseCases(deps),
  };
}

export type PageUseCases = ReturnType<typeof createPageUseCases>;
