import { isDeepStrictEqual } from "node:util";
import {
  type CanvasContent,
  formatRef,
  PAGE_KIND,
  PAGE_KINDS,
  PAGE_LIMITS,
  type PageKind,
  pageRef,
} from "@khizana/shared/host";
import type { HostUseCases } from "../../host/create-host";
import type { PageTreeItem, SpaceView } from "../../modules/pages/application/page-deps";
import type { CallContext } from "../../modules/shared/call-context";
import { checkedCanvasContents } from "./board-checks";
import type { ExamplePage, ExampleSpace, MentionOf } from "./example-types";

// Saves by one member within the debounce window collapse into one version, so each revision is
// stamped a full window after the one before it.
const VERSION_GAP_MS = PAGE_LIMITS.versionDebounceMs + 60_000;

export interface SeedClock {
  now(): Date;
  /** Moves the clock back, for a page whose revisions then step it forward again. */
  rewind(ms: number): void;
  advance(ms: number): void;
}

export function createSeedClock(): SeedClock {
  let lagMs = 0;
  return {
    now: () => new Date(Date.now() - lagMs),
    rewind(ms) {
      lagMs += ms;
    },
    advance(ms) {
      lagMs = Math.max(0, lagMs - ms);
    },
  };
}

export interface SeedDeps {
  readonly pages: HostUseCases["pages"];
  readonly spaces: HostUseCases["spaces"];
  readonly ctx: CallContext;
  readonly clock: SeedClock;
  /** Rewrites an existing canvas whose boards no longer match its example. */
  readonly refreshBoards: boolean;
}

export interface SeedReport {
  spacesCreated: number;
  pagesCreated: Record<PageKind, number>;
  pagesSkipped: number;
  pagesArchived: number;
  boardsCreated: number;
  boardPagesRefreshed: number;
  revisionsSaved: number;
}

type PageSlots = Map<string, string>;

function slotOf(parentId: string, title: string): string {
  return `${parentId}/${title}`;
}

function allPages(spaces: readonly ExampleSpace[]): ExamplePage[] {
  return spaces.flatMap((space) => PAGE_KINDS.flatMap((kind) => space.pages[kind] ?? []));
}

export async function seedExamples(
  deps: SeedDeps,
  examples: readonly ExampleSpace[],
): Promise<SeedReport> {
  const { pages, spaces, ctx, clock } = deps;
  const boardContents = checkedCanvasContents(examples);
  const report: SeedReport = {
    spacesCreated: 0,
    pagesCreated: { doc: 0, canvas: 0 },
    pagesSkipped: 0,
    pagesArchived: 0,
    boardsCreated: 0,
    boardPagesRefreshed: 0,
    revisionsSaved: 0,
  };
  const titles = new Map(allPages(examples).map((page) => [page.key, page.title]));
  const ids = new Map<string, string>();

  function idOf(key: string): string {
    const id = ids.get(key);
    if (id === undefined) throw new Error(`Example page "${key}" is used before it is created.`);
    return id;
  }

  function boardsOf(key: string): CanvasContent {
    const content = boardContents.get(key);
    if (content === undefined) throw new Error(`Example page "${key}" has no boards.`);
    return content;
  }

  const mention: MentionOf = (key) => `[${titles.get(key)}](${formatRef(pageRef(idOf(key)))})`;

  async function ensureSpace(example: ExampleSpace): Promise<SpaceView> {
    const existing = (await spaces.listSpaces(ctx)).find((space) => space.name === example.name);
    if (existing !== undefined) return existing;
    report.spacesCreated += 1;
    return spaces.createSpace(ctx, {
      name: example.name,
      icon: example.icon,
      accent: example.accent,
    });
  }

  async function existingSlots(space: SpaceView): Promise<PageSlots> {
    const live = await pages.listPages(ctx, space.id);
    const trashed = (await pages.listTrash(ctx)).filter((page) => page.spaceId === space.id);
    const all: readonly PageTreeItem[] = [...live, ...trashed];
    return new Map(
      all.flatMap((page) =>
        page.parentId === null ? [] : [[slotOf(page.parentId, page.title), page.id]],
      ),
    );
  }

  /** Steps the clock back before the page is created, then forward once per later save. */
  async function withRevisions<T>(
    revisions: readonly T[],
    create: () => Promise<string>,
    save: (pageId: string, revision: T) => Promise<unknown>,
  ): Promise<string> {
    clock.rewind(revisions.length * VERSION_GAP_MS);
    const pageId = await create();
    for (const revision of revisions) {
      clock.advance(VERSION_GAP_MS);
      await save(pageId, revision);
      report.revisionsSaved += 1;
    }
    return pageId;
  }

  function createDocPage(example: ExamplePage, parentId: string): Promise<string> {
    return withRevisions(
      example.revisions ?? [],
      async () => {
        const markdown = example.body?.(mention);
        const page = await pages.createPageFromMarkdown(ctx, {
          parentId,
          title: example.title,
          kind: PAGE_KIND.doc,
          markdown,
        });
        return page.id;
      },
      (pageId, edits) => pages.editPage(ctx, pageId, edits),
    );
  }

  function createBoardPage(example: ExamplePage, kind: PageKind, parentId: string) {
    const content = boardsOf(example.key);
    return withRevisions(
      example.canvasRevisions ?? [],
      async () => {
        const page = await pages.createPage(ctx, { parentId, title: example.title, kind, content });
        report.boardsCreated += content.boards.length;
        return page.id;
      },
      (pageId, edits) => pages.editCanvas(ctx, pageId, { edits }),
    );
  }

  async function createPage(example: ExamplePage, kind: PageKind, parentId: string) {
    const pageId =
      kind === PAGE_KIND.doc
        ? await createDocPage(example, parentId)
        : await createBoardPage(example, kind, parentId);
    report.pagesCreated[kind] += 1;
    if (example.archived === true) {
      await pages.archivePage(ctx, pageId);
      report.pagesArchived += 1;
    }
    return pageId;
  }

  /** A canvas with revisions is left alone: its saved boards differ from the example on purpose. */
  async function refreshBoardPage(example: ExamplePage, pageId: string): Promise<void> {
    if (example.canvasRevisions !== undefined) return;
    const page = await pages.getPage(ctx, pageId);
    const content = boardsOf(example.key);
    if (isDeepStrictEqual(page.doc, content)) return;
    await pages.updatePage(ctx, pageId, { content, docVersion: page.docVersion });
    report.boardPagesRefreshed += 1;
  }

  async function ensurePage(
    example: ExamplePage,
    kind: PageKind,
    space: SpaceView,
    slots: PageSlots,
  ) {
    const parentId = example.parent === undefined ? space.rootPageId : idOf(example.parent);
    const existingId = slots.get(slotOf(parentId, example.title));
    if (existingId !== undefined) {
      report.pagesSkipped += 1;
      ids.set(example.key, existingId);
      if (deps.refreshBoards && kind !== PAGE_KIND.doc) await refreshBoardPage(example, existingId);
      return;
    }
    ids.set(example.key, await createPage(example, kind, parentId));
  }

  for (const example of examples) {
    const space = await ensureSpace(example);
    const slots = await existingSlots(space);
    for (const kind of PAGE_KINDS) {
      for (const page of example.pages[kind] ?? []) {
        await ensurePage(page, kind, space, slots);
      }
    }
  }
  return report;
}
