import { AppError } from "@anbase/errors";
import {
  emptyPageDoc,
  PAGE_BATCH_LIMITS,
  PAGE_BATCH_OUTCOMES,
  PAGE_CONFLICT_MODES,
  PAGE_DOC_TYPE,
  PAGE_KIND,
  PAGE_LIMITS,
  type PageBatchOutcome,
  type PageConflictMode,
  type PageDoc,
} from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import { type BatchPath, joinPath, nameKey, parseBatchPath, titledBody } from "./page-batch-paths";
import { type PageUseCaseDeps, type PageView, writeAccess } from "./page-deps";
import { kindAdapter, requireDoc } from "./page-kinds/resolve-kind";
import {
  checkedContent,
  checkedTitle,
  invalid,
  isLive,
  liveChildren,
  markdownWouldLose,
  pageArchived,
  pathExists,
  requirePageRoom,
} from "./page-rules";
import type { PageNode } from "./page-store";
import type { CreatePageInput, UpdatePageInput } from "./page-use-cases";
import { linkWikiPages, type PageNameResolver, wikiLinkTargets } from "./page-wiki-links";

const [SKIP, UPDATE, FAIL] = PAGE_CONFLICT_MODES;
const [CREATED, UPDATED, SKIPPED, FAILED] = PAGE_BATCH_OUTCOMES;
const ITEMS_FIELD = "items";

export interface PageBatchItem {
  readonly path: string;
  readonly markdown: string;
  readonly title?: string;
}

export interface PageBatchInput {
  readonly parentId: string;
  readonly items: readonly PageBatchItem[];
  readonly onConflict?: PageConflictMode;
}

export interface PageBatchEntry {
  readonly id: string;
  readonly title: string;
  readonly path: string;
  readonly outcome: PageBatchOutcome;
  /** Why the save failed, for a failed entry only. */
  readonly code?: string;
}

export interface PageBatchResult {
  readonly items: readonly PageBatchEntry[];
  readonly created: number;
  readonly updated: number;
  readonly skipped: number;
  readonly failed: number;
  /** Paths left unwritten after a failed save. */
  readonly notAttempted: readonly string[];
}

interface PlanStep extends PageBatchEntry {
  readonly parentId: string;
  /** Null for a folder page no item has given a body yet. */
  readonly body: string | null;
}

interface ReadyStep extends PlanStep {
  readonly doc: PageDoc;
  readonly docVersion: number;
}

interface PlanState {
  readonly mode: PageConflictMode;
  readonly index: Map<string, Map<string, string>>;
  readonly steps: PlanStep[];
  readonly planned: Map<string, number>;
  readonly matched: Set<string>;
}

interface BatchWrites {
  readonly getPage: (ctx: CallContext, id: string) => Promise<PageView>;
  readonly createPage: (ctx: CallContext, input: CreatePageInput) => Promise<PageView>;
  readonly updatePage: (ctx: CallContext, id: string, input: UpdatePageInput) => Promise<PageView>;
}

function checkedItems(items: readonly PageBatchItem[]): void {
  if (items.length > PAGE_BATCH_LIMITS.itemsPerCall) {
    throw invalid(ITEMS_FIELD, `Send at most ${PAGE_BATCH_LIMITS.itemsPerCall} items a call.`);
  }
  if (items.some((item) => item.markdown.length > PAGE_LIMITS.markdownChars)) {
    throw invalid(ITEMS_FIELD, `A page is at most ${PAGE_LIMITS.markdownChars} characters.`);
  }
}

/** Live children by name, the first in position order winning, so a repeat finds the same page. */
function childIndex(tree: readonly PageNode[]): Map<string, Map<string, string>> {
  const index = new Map<string, Map<string, string>>();
  const parents = new Set(tree.map((node) => node.parentId));
  for (const parentId of parents) {
    if (parentId === null) continue;
    const names = new Map<string, string>();
    for (const child of liveChildren(tree, parentId)) {
      const key = nameKey(child.title);
      if (!names.has(key)) names.set(key, child.id);
    }
    index.set(parentId, names);
  }
  return index;
}

function childOf(state: PlanState, parentId: string, title: string): string | undefined {
  return state.index.get(parentId)?.get(nameKey(title));
}

function claim(state: PlanState, step: PlanStep): void {
  const names = state.index.get(step.parentId) ?? new Map<string, string>();
  names.set(nameKey(step.title), step.id);
  state.index.set(step.parentId, names);
  state.planned.set(step.id, state.steps.push(step) - 1);
}

function sameAsAnother(path: string) {
  return invalid(ITEMS_FIELD, `${path} names the same page as another item.`);
}

function countOf(entries: readonly PageBatchEntry[], outcome: PageBatchOutcome): number {
  return entries.filter((entry) => entry.outcome === outcome).length;
}

function toEntry({ id, title, path, outcome }: PlanStep): PageBatchEntry {
  return { id, title, path, outcome };
}

export function createPageBatchUseCases(deps: PageUseCaseDeps, writes: BatchWrites) {
  const { markdown: codec } = deps;
  const docKind = kindAdapter(deps.kinds, PAGE_KIND.doc);

  /** The page each folder names, planning the missing ones; returns the page the file sits under. */
  function planFolders(state: PlanState, batchPath: BatchPath, parentId: string): string {
    let under = parentId;
    batchPath.folders.forEach((folder, depth) => {
      const found = childOf(state, under, folder);
      if (found !== undefined) {
        under = found;
        return;
      }
      const path = joinPath(batchPath.folders.slice(0, depth + 1));
      const step = { id: deps.newId(), parentId: under, title: checkedTitle(folder), path };
      claim(state, { ...step, outcome: CREATED, body: null });
      under = step.id;
    });
    return under;
  }

  function planLeaf(state: PlanState, item: PageBatchItem, batchPath: BatchPath, under: string) {
    const titled = titledBody(item.markdown, batchPath.stem, item.title);
    const title = checkedTitle(titled.title);
    const leaf = { parentId: under, title, path: batchPath.path, body: titled.markdown };
    const found = childOf(state, under, title);
    if (found === undefined) {
      claim(state, { ...leaf, id: deps.newId(), outcome: CREATED });
      return;
    }
    const at = state.planned.get(found);
    if (at === undefined) {
      if (state.matched.has(found)) throw sameAsAnother(batchPath.path);
      if (state.mode === FAIL) throw pathExists(batchPath.path);
      state.matched.add(found);
      const outcome = state.mode === UPDATE ? UPDATED : SKIPPED;
      state.steps.push({ ...leaf, id: found, outcome });
      return;
    }
    const folder = state.steps[at];
    if (folder === undefined || folder.body !== null) throw sameAsAnother(batchPath.path);
    state.steps[at] = { ...folder, ...leaf, id: found, outcome: CREATED };
  }

  function plan(input: PageBatchInput, tree: readonly PageNode[]): PlanStep[] {
    const state: PlanState = {
      mode: input.onConflict ?? SKIP,
      index: childIndex(tree),
      steps: [],
      planned: new Map(),
      matched: new Set(),
    };
    for (const item of input.items) {
      const batchPath = parseBatchPath(item.path);
      planLeaf(state, item, batchPath, planFolders(state, batchPath, input.parentId));
    }
    return state.steps;
  }

  /** A name one page of the batch carries, else a title one live page of the workspace has. */
  async function nameResolver(ctx: CallContext, steps: readonly PlanStep[]) {
    const known = new Map<string, string | null>();
    const remember = (name: string, id: string) => {
      const key = nameKey(name);
      const seen = known.get(key);
      known.set(key, seen === undefined || seen === id ? id : null);
    };
    for (const step of steps) {
      remember(step.title, step.id);
      remember(parseBatchPath(step.path).stem, step.id);
    }
    const targets = steps.flatMap((step) => wikiLinkTargets(step.body ?? ""));
    if (targets.some((target) => !known.has(nameKey(target)))) {
      const others = new Map<string, string | null>();
      for (const space of await deps.pages.listLiveSpaces(ctx.workspaceId)) {
        for (const node of await deps.pages.listTree(ctx.workspaceId, space.id)) {
          if (!isLive(node)) continue;
          const key = nameKey(node.title);
          others.set(key, others.has(key) ? null : node.id);
        }
      }
      for (const [key, id] of others) if (!known.has(key)) known.set(key, id);
    }
    const resolve: PageNameResolver = (name) => known.get(nameKey(name)) ?? null;
    return resolve;
  }

  /** Every body as it will be saved, checked now, and every update target checked as it is. */
  async function ready(ctx: CallContext, steps: readonly PlanStep[], resolve: PageNameResolver) {
    const updated = steps.filter((step) => step.outcome === UPDATED).map((step) => step.id);
    const current = new Map(
      (await deps.pages.findPages(ctx.workspaceId, updated)).map((page) => [page.id, page]),
    );
    return steps.map((step): ReadyStep => {
      if (step.outcome === SKIPPED) return { ...step, doc: emptyPageDoc(), docVersion: 0 };
      const markdown = linkWikiPages(step.body ?? "", resolve);
      const content = codec.parse(markdown, deps.newId);
      const doc: PageDoc = { type: PAGE_DOC_TYPE, content };
      checkedContent(docKind, doc);
      const page = current.get(step.id);
      const target = page === undefined ? null : requireDoc(page);
      if (target !== null && !target.content.every((block) => codec.hasLosslessForm(block))) {
        throw markdownWouldLose();
      }
      return { ...step, doc, docVersion: page?.docVersion ?? 0 };
    });
  }

  async function save(ctx: CallContext, step: ReadyStep): Promise<void> {
    switch (step.outcome) {
      case CREATED:
        await writes.createPage(ctx, {
          id: step.id,
          parentId: step.parentId,
          title: step.title,
          doc: step.doc,
        });
        return;
      case UPDATED:
        await writes.updatePage(ctx, step.id, { doc: step.doc, docVersion: step.docVersion });
        return;
      case SKIPPED:
      case FAILED:
        return;
    }
  }

  /**
   * Plans and checks every item before the first write, so a refused path, title, body, page
   * count or update target writes nothing. Each page is then its own save with its own audit
   * row; a save that still fails, such as on a concurrent edit, stops the batch and the reply
   * names it and the paths not attempted. A repeat with skip or update finds the pages made.
   */
  async function createPages(ctx: CallContext, input: PageBatchInput): Promise<PageBatchResult> {
    await writeAccess(deps, ctx);
    checkedItems(input.items);
    const parent = await writes.getPage(ctx, input.parentId);
    if (parent.archivedAt !== null) throw pageArchived();
    const tree = (await deps.pages.listTree(ctx.workspaceId, parent.spaceId)).filter(isLive);
    const steps = plan({ ...input, parentId: parent.id }, tree);
    requirePageRoom(await deps.pages.countLive(ctx.workspaceId), countOf(steps, CREATED));
    const readied = await ready(ctx, steps, await nameResolver(ctx, steps));
    const items: PageBatchEntry[] = [];
    for (const [at, step] of readied.entries()) {
      try {
        await save(ctx, step);
        items.push(toEntry(step));
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        items.push({ ...toEntry(step), outcome: FAILED, code: error.code });
        return summary(items, readied.slice(at + 1));
      }
    }
    return summary(items, []);
  }

  return { createPages };
}

function summary(items: readonly PageBatchEntry[], rest: readonly PlanStep[]): PageBatchResult {
  return {
    items,
    created: countOf(items, CREATED),
    updated: countOf(items, UPDATED),
    skipped: countOf(items, SKIPPED),
    failed: countOf(items, FAILED),
    notAttempted: rest.map((step) => step.path),
  };
}
