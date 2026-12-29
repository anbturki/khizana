import { describe, expect, test } from "bun:test";
import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { emptyPageDoc } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import {
  createPageHarness,
  OTHER_WORKSPACE,
  type PageHarness,
  USERS,
} from "../testing/page-harness";

const PAGE_BODY = emptyPageDoc();

interface Seeded {
  readonly spaceId: string;
  readonly rootId: string;
  readonly pageId: string;
  readonly archivedId: string;
}

async function seed(h: PageHarness): Promise<Seeded> {
  const space = await h.spaces.createSpace(h.ctx(), { name: "Private" });
  const page = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId, title: "P" });
  const archived = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId });
  await h.pages.archivePage(h.ctx(), archived.id);
  return { spaceId: space.id, rootId: space.rootPageId, pageId: page.id, archivedId: archived.id };
}

type Attempt = (h: PageHarness, ctx: CallContext, s: Seeded) => Promise<unknown>;

const READS: Record<string, Attempt> = {
  getPage: (h, ctx, s) => h.pages.getPage(ctx, s.pageId),
  listPages: (h, ctx, s) => h.pages.listPages(ctx, s.spaceId),
  getSpace: (h, ctx, s) => h.spaces.getSpace(ctx, s.spaceId),
};

const WRITES: Record<string, Attempt> = {
  createPage: (h, ctx, s) => h.pages.createPage(ctx, { parentId: s.rootId }),
  updatePage: (h, ctx, s) =>
    h.pages.updatePage(ctx, s.pageId, { title: "x", doc: PAGE_BODY, docVersion: 1 }),
  movePage: (h, ctx, s) => h.pages.movePage(ctx, s.pageId, { parentId: s.rootId, position: 0 }),
  archivePage: (h, ctx, s) => h.pages.archivePage(ctx, s.pageId),
  restorePage: (h, ctx, s) => h.pages.restorePage(ctx, s.archivedId),
  updateSpace: (h, ctx, s) => h.spaces.updateSpace(ctx, s.spaceId, { name: "x" }),
};

const WORKSPACE_WRITES: Record<string, (h: PageHarness, ctx: CallContext) => Promise<unknown>> = {
  createSpace: (h, ctx) => h.spaces.createSpace(ctx, { name: "x" }),
};

const BY_ID = Object.entries({ ...READS, ...WRITES });

describe("page tenancy contract", () => {
  test.each(BY_ID)("%s: another workspace's ids are not found", async (_name, attempt) => {
    const h = createPageHarness();
    const s = await seed(h);
    const rows = h.audit.events.length;
    const outsider = h.ctx(USERS.outsider, OTHER_WORKSPACE);
    await expect(attempt(h, outsider, s)).rejects.toBeInstanceOf(NotFoundError);
    expect(h.audit.events).toHaveLength(rows);
  });

  test.each(BY_ID)("%s: a non-member naming the workspace is not found", async (_name, attempt) => {
    const h = createPageHarness();
    const s = await seed(h);
    await expect(attempt(h, h.ctx(USERS.outsider), s)).rejects.toBeInstanceOf(NotFoundError);
  });

  test("listing spaces and trash in another workspace shows nothing of this one", async () => {
    const h = createPageHarness();
    await seed(h);
    const outsider = h.ctx(USERS.outsider, OTHER_WORKSPACE);
    expect(await h.spaces.listSpaces(outsider)).toEqual([]);
    expect(await h.pages.listTrash(outsider)).toEqual([]);
    await expect(h.spaces.listSpaces(h.ctx(USERS.outsider))).rejects.toBeInstanceOf(NotFoundError);
  });

  test.each(Object.entries(WRITES))("%s: a viewer is forbidden", async (_name, attempt) => {
    const h = createPageHarness();
    const s = await seed(h);
    await expect(attempt(h, h.ctx(USERS.viewer), s)).rejects.toBeInstanceOf(ForbiddenError);
  });

  test.each(Object.entries(WORKSPACE_WRITES))("%s: a viewer is forbidden", async (_n, attempt) => {
    const h = createPageHarness();
    await expect(attempt(h, h.ctx(USERS.viewer))).rejects.toBeInstanceOf(ForbiddenError);
  });

  test.each(Object.entries(READS))("%s: a viewer may read", async (_name, attempt) => {
    const h = createPageHarness();
    const s = await seed(h);
    await expect(attempt(h, h.ctx(USERS.viewer), s)).resolves.toBeDefined();
  });

  test("a move to a parent in another workspace is not found", async () => {
    const h = createPageHarness();
    const s = await seed(h);
    const theirs = await h.spaces.createSpace(h.ctx(USERS.outsider, OTHER_WORKSPACE), {
      name: "Theirs",
    });
    const move = h.pages.movePage(h.ctx(), s.pageId, { parentId: theirs.rootPageId });
    await expect(move).rejects.toBeInstanceOf(NotFoundError);
    const create = h.pages.createPage(h.ctx(), { parentId: theirs.rootPageId });
    await expect(create).rejects.toBeInstanceOf(NotFoundError);
  });
});
