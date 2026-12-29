import { NotFoundError } from "@anbase/errors";
import { PAGE_READ_LIMITS, type PageKind } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import { type PageTreeItem, type PageUseCaseDeps, readAccess, toTreeItem } from "./page-deps";
import { docOf, kindAdapter } from "./page-kinds/resolve-kind";
import {
  ancestors,
  invalid,
  isLive,
  liveChildren,
  requireId,
  subtree,
  UNTITLED_PAGE,
} from "./page-rules";
import type { PageSectionCandidate } from "./page-section-search";
import { type PageSection, pageSections } from "./page-sections";
import type { PageNode, StoredPage } from "./page-store";

const PATH_JOIN = " > ";
const CURSOR_PATTERN = /^\d{1,9}$/;
const WHITESPACE_RUN = /\s+/g;

export interface SearchPagesInput {
  readonly text: string;
  readonly spaceId?: string;
  /** That page and every page under it. */
  readonly underPageId?: string;
  readonly updatedAfter?: Date;
  /** Only pages of this kind. */
  readonly kind?: PageKind;
  readonly limit?: number;
}

export interface PageSectionHit {
  readonly pageId: string;
  readonly title: string;
  readonly kind: PageKind;
  /** The pages above, the page, then the headings above the section. */
  readonly path: string;
  /** A heading's sectionId, or a board's id. */
  readonly sectionId: string;
  readonly heading: string;
  readonly snippet: string;
  /** The section's markdown, or the board's markup, in characters. */
  readonly charCount: number;
}

export interface ListPageTreeInput {
  readonly spaceId: string;
  /** Absent: the space's root page. */
  readonly parentId?: string;
  readonly depth?: number;
  readonly cursor?: string;
}

export interface PageTreeEntry extends PageTreeItem {
  /** One for the parent's own children. */
  readonly depth: number;
  readonly hasChildren: boolean;
}

export interface PageTreePage {
  readonly items: readonly PageTreeEntry[];
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}

interface HitSection {
  readonly sectionId: string;
  readonly heading: string;
  readonly parents: readonly string[];
  readonly charCount: number;
}

interface LoadedPage {
  readonly page: StoredPage;
  readonly crumbs: readonly string[];
  readonly sections: readonly HitSection[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(Math.trunc(value), min), max);
}

function cursorOffset(cursor: string | undefined): number {
  if (cursor === undefined) return 0;
  if (!CURSOR_PATTERN.test(cursor)) throw invalid("cursor", "Send a cursor from a reply.");
  return Number(cursor);
}

function plain(snippet: string): string {
  return snippet.replace(WHITESPACE_RUN, " ").trim().slice(0, PAGE_READ_LIMITS.snippetChars);
}

function markdownSection(section: PageSection): HitSection {
  const { sectionId, heading, parents } = section;
  return { sectionId, heading, parents, charCount: section.end - section.start };
}

function titleOf(node: PageNode): string {
  return node.title === "" ? UNTITLED_PAGE : node.title;
}

function walk(nodes: readonly PageNode[], parentId: string, maxDepth: number): PageTreeEntry[] {
  const parents = new Set(nodes.map((node) => node.parentId));
  const entries: PageTreeEntry[] = [];
  const visit = (id: string, depth: number) => {
    for (const child of liveChildren(nodes, id)) {
      entries.push({ ...toTreeItem(child), depth, hasChildren: parents.has(child.id) });
      if (depth < maxDepth) visit(child.id, depth + 1);
    }
  };
  visit(parentId, 1);
  return entries;
}

/** Finding pages: section search over the index, and the tree a level or a few at a time. */
export function createPageFindingUseCases(deps: PageUseCaseDeps) {
  const { pages, markdown: codec, sectionSearch } = deps;

  async function liveTree(ctx: CallContext, spaceId: string): Promise<readonly PageNode[]> {
    const space = await pages.findSpace(ctx.workspaceId, requireId(spaceId));
    if (space === null) throw new NotFoundError();
    return (await pages.listTree(ctx.workspaceId, space.id)).filter(isLive);
  }

  async function workspaceNodes(ctx: CallContext): Promise<readonly PageNode[]> {
    const spaces = await pages.listLiveSpaces(ctx.workspaceId);
    const trees = await Promise.all(spaces.map((space) => liveTree(ctx, space.id)));
    return trees.flat();
  }

  async function placeScope(ctx: CallContext, input: SearchPagesInput) {
    if (input.underPageId === undefined) {
      if (input.spaceId === undefined) return undefined;
      return liveTree(ctx, input.spaceId);
    }
    const under = await pages.findPage(ctx.workspaceId, requireId(input.underPageId));
    if (under === null || !isLive(under)) throw new NotFoundError();
    const outside = input.spaceId !== undefined && input.spaceId !== under.spaceId;
    if (outside) return [];
    const tree = await pages.listTree(ctx.workspaceId, under.spaceId);
    return subtree(tree, under.id).filter(isLive);
  }

  /** The page ids a search may hit; absent when it may hit every page. */
  async function scopeOf(ctx: CallContext, input: SearchPagesInput) {
    const placed = await placeScope(ctx, input);
    if (input.kind === undefined) return placed?.map((node) => node.id);
    const nodes = placed ?? (await workspaceNodes(ctx));
    return nodes.filter((node) => node.kind === input.kind).map((node) => node.id);
  }

  function sectionsOf(page: StoredPage): readonly HitSection[] {
    const doc = docOf(page);
    if (doc !== null) {
      return pageSections(codec.project(doc), codec.blockSeparator).map(markdownSection);
    }
    return kindAdapter(deps.kinds, page.kind)
      .outline(page.doc)
      .map((entry) => ({
        sectionId: entry.id,
        heading: entry.title,
        parents: [],
        charCount: entry.charCount,
      }));
  }

  async function loadPages(ctx: CallContext, ids: readonly string[]) {
    const found = (await pages.findPages(ctx.workspaceId, ids)).filter(isLive);
    const trees = new Map<string, readonly PageNode[]>();
    const loaded = new Map<string, LoadedPage>();
    for (const page of found) {
      const tree = trees.get(page.spaceId) ?? (await pages.listTree(ctx.workspaceId, page.spaceId));
      trees.set(page.spaceId, tree);
      const crumbs = [...ancestors(tree, page), page].map(titleOf);
      loaded.set(page.id, { page, crumbs, sections: sectionsOf(page) });
    }
    return loaded;
  }

  function toHit(candidate: PageSectionCandidate, loaded: LoadedPage): PageSectionHit | null {
    const section = loaded.sections.find((one) => one.sectionId === candidate.sectionId);
    if (section === undefined) return null;
    return {
      pageId: loaded.page.id,
      title: titleOf(loaded.page),
      kind: loaded.page.kind,
      path: [...loaded.crumbs, ...section.parents].join(PATH_JOIN),
      sectionId: section.sectionId,
      heading: section.heading,
      snippet: plain(candidate.snippet),
      charCount: section.charCount,
    };
  }

  /** Hits on pages since archived, or on sections since renamed, are dropped. */
  async function searchPages(
    ctx: CallContext,
    input: SearchPagesInput,
  ): Promise<readonly PageSectionHit[]> {
    await readAccess(deps, ctx);
    const max = PAGE_READ_LIMITS.searchMaxHits;
    const limit = clamp(input.limit ?? max, 1, max);
    const pageIds = await scopeOf(ctx, input);
    if (pageIds?.length === 0) return [];
    const candidates = await sectionSearch.query(ctx, {
      text: input.text,
      pageIds,
      updatedAfter: input.updatedAfter,
      limit,
    });
    const loaded = await loadPages(ctx, [...new Set(candidates.map((hit) => hit.pageId))]);
    const hits: PageSectionHit[] = [];
    for (const candidate of candidates) {
      const page = loaded.get(candidate.pageId);
      const hit = page === undefined ? null : toHit(candidate, page);
      if (hit !== null) hits.push(hit);
    }
    return hits.slice(0, limit);
  }

  async function listPageTree(ctx: CallContext, input: ListPageTreeInput): Promise<PageTreePage> {
    await readAccess(deps, ctx);
    const tree = await liveTree(ctx, input.spaceId);
    const root = tree.find((node) => node.parentId === null);
    const parentId = input.parentId ?? root?.id;
    if (parentId === undefined || !tree.some((node) => node.id === parentId)) {
      throw new NotFoundError();
    }
    const depth = clamp(
      input.depth ?? PAGE_READ_LIMITS.listDefaultDepth,
      1,
      PAGE_READ_LIMITS.listMaxDepth,
    );
    const offset = cursorOffset(input.cursor);
    const entries = walk(tree, parentId, depth);
    const end = offset + PAGE_READ_LIMITS.listPageSize;
    const hasMore = end < entries.length;
    return {
      items: entries.slice(offset, end),
      hasMore,
      nextCursor: hasMore ? String(end) : null,
    };
  }

  return { searchPages, listPageTree };
}
