import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import { PAGE_ERROR_CODES, PAGE_LIMITS, type PageDoc } from "@khizana/shared/host";
import { PAGE_AUDIT_ACTIONS, SPACE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { createPageHarness, type PageHarness } from "../testing/page-harness";

const MINUTE_MS = 60_000;

function paragraph(id: string, text: string) {
  return { type: "paragraph", attrs: { id }, content: [{ type: "text", text }] };
}

function docOf(...blocks: ReturnType<typeof paragraph>[]): PageDoc {
  return { type: "doc", content: blocks };
}

async function spaceWithRoot(h: PageHarness) {
  return h.spaces.createSpace(h.ctx(), { name: "Notes" });
}

describe("spaces", () => {
  test("creating a space makes exactly one empty root page and one audit row", async () => {
    const h = createPageHarness();
    const space = await spaceWithRoot(h);
    expect(space).toMatchObject({ name: "Notes", accent: "teal", icon: null, landingPageId: null });
    const tree = await h.pages.listPages(h.ctx(), space.id);
    expect(tree).toHaveLength(1);
    const root = await h.pages.getPage(h.ctx(), space.rootPageId);
    expect(root).toMatchObject({ parentId: null, title: "Notes", docVersion: 1, ancestors: [] });
    expect(root.doc).toEqual({ type: "doc", content: [] });
    expect(h.audit.events.map((e) => e.action)).toEqual([SPACE_AUDIT_ACTIONS.created]);
    expect(h.audit.events[0]?.target).toEqual({ kind: "space", id: space.id });
  });

  test("a new workspace has no spaces and no pages", async () => {
    const h = createPageHarness();
    expect(await h.spaces.listSpaces(h.ctx())).toEqual([]);
    expect(await h.pages.listTrash(h.ctx())).toEqual([]);
  });

  test("update changes name, icon and accent; an unknown accent is refused", async () => {
    const h = createPageHarness();
    const space = await spaceWithRoot(h);
    const updated = await h.spaces.updateSpace(h.ctx(), space.id, { icon: "📚", accent: "rose" });
    expect(updated).toMatchObject({ name: "Notes", icon: "📚", accent: "rose" });
    const bad = h.spaces.updateSpace(h.ctx(), space.id, { accent: "#ff0000" });
    await expect(bad).rejects.toBeInstanceOf(UnprocessableError);
    await expect(h.spaces.createSpace(h.ctx(), { name: "  " })).rejects.toBeInstanceOf(
      UnprocessableError,
    );
  });

  test("archiving the root page takes the space off the list; restore brings it back", async () => {
    const h = createPageHarness();
    const space = await spaceWithRoot(h);
    await h.pages.archivePage(h.ctx(), space.rootPageId);
    expect(await h.spaces.listSpaces(h.ctx())).toEqual([]);
    await h.pages.restorePage(h.ctx(), space.rootPageId);
    expect((await h.spaces.listSpaces(h.ctx())).map((s) => s.id)).toEqual([space.id]);
  });
});

describe("page tree", () => {
  test("pages nest under a parent and breadcrumbs follow the tree", async () => {
    const h = createPageHarness();
    const space = await spaceWithRoot(h);
    const parent = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId, title: "A" });
    const child = await h.pages.createPage(h.ctx(), { parentId: parent.id, title: "A1" });
    expect(child.ancestors.map((c) => c.title)).toEqual(["Notes", "A"]);
    expect(child.spaceId).toBe(space.id);
    const actions = h.audit.events.map((e) => e.action);
    expect(actions.filter((a) => a === PAGE_AUDIT_ACTIONS.created)).toHaveLength(2);
  });

  test("a new page appends, or lands at the given position and renumbers its siblings", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const a = await h.pages.createPage(h.ctx(), { parentId: rootPageId, title: "a" });
    const b = await h.pages.createPage(h.ctx(), { parentId: rootPageId, title: "b" });
    const first = await h.pages.createPage(h.ctx(), {
      parentId: rootPageId,
      title: "first",
      position: 0,
    });
    const tree = await h.pages.listPages(h.ctx(), a.spaceId);
    const siblings = tree.filter((p) => p.parentId === rootPageId);
    expect(siblings.sort((x, y) => x.position - y.position).map((p) => p.id)).toEqual([
      first.id,
      a.id,
      b.id,
    ]);
  });

  test("reorder within a parent is audited as reordered; a no-op leaves no row", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const a = await h.pages.createPage(h.ctx(), { parentId: rootPageId });
    const b = await h.pages.createPage(h.ctx(), { parentId: rootPageId });
    const moved = await h.pages.movePage(h.ctx(), b.id, { parentId: rootPageId, position: 0 });
    expect(moved.position).toBe(0);
    expect((await h.pages.getPage(h.ctx(), a.id)).position).toBe(1);
    expect(h.audit.events.at(-1)?.action).toBe(PAGE_AUDIT_ACTIONS.reordered);
    const rows = h.audit.events.length;
    await h.pages.movePage(h.ctx(), b.id, { parentId: rootPageId, position: 0 });
    expect(h.audit.events).toHaveLength(rows);
  });

  test("move carries the subtree to another space", async () => {
    const h = createPageHarness();
    const source = await spaceWithRoot(h);
    const target = await h.spaces.createSpace(h.ctx(), { name: "Work" });
    const a = await h.pages.createPage(h.ctx(), { parentId: source.rootPageId, title: "A" });
    const a1 = await h.pages.createPage(h.ctx(), { parentId: a.id, title: "A1" });
    const moved = await h.pages.movePage(h.ctx(), a.id, { parentId: target.rootPageId });
    expect(moved).toMatchObject({ spaceId: target.id, parentId: target.rootPageId });
    const child = await h.pages.getPage(h.ctx(), a1.id);
    expect(child.spaceId).toBe(target.id);
    expect(child.ancestors.map((c) => c.title)).toEqual(["Work", "A"]);
    expect(h.audit.events.at(-1)?.action).toBe(PAGE_AUDIT_ACTIONS.moved);
  });

  test("a page cannot move under itself, and a root page cannot move", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const a = await h.pages.createPage(h.ctx(), { parentId: rootPageId });
    const a1 = await h.pages.createPage(h.ctx(), { parentId: a.id });
    const cycle = h.pages.movePage(h.ctx(), a.id, { parentId: a1.id });
    await expect(cycle).rejects.toMatchObject({ code: PAGE_ERROR_CODES.invalidMove });
    const self = h.pages.movePage(h.ctx(), a.id, { parentId: a.id });
    await expect(self).rejects.toMatchObject({ code: PAGE_ERROR_CODES.invalidMove });
    const root = h.pages.movePage(h.ctx(), rootPageId, { parentId: a.id });
    await expect(root).rejects.toMatchObject({ code: PAGE_ERROR_CODES.invalidMove });
  });
});

describe("trash", () => {
  test("archive takes the subtree; restore brings back only what that archive took", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const a = await h.pages.createPage(h.ctx(), { parentId: rootPageId, title: "A" });
    const a1 = await h.pages.createPage(h.ctx(), { parentId: a.id, title: "A1" });
    const a2 = await h.pages.createPage(h.ctx(), { parentId: a.id, title: "A2" });
    await h.pages.archivePage(h.ctx(), a2.id);
    h.advance(MINUTE_MS);
    const archived = await h.pages.archivePage(h.ctx(), a.id);
    expect(archived.archivedAt).not.toBeNull();
    expect(h.audit.events.at(-1)?.summary).toEqual({ pages: 2 });
    expect((await h.pages.listPages(h.ctx(), a.spaceId)).map((p) => p.id)).toEqual([rootPageId]);
    expect((await h.pages.listTrash(h.ctx())).map((p) => p.id).sort()).toEqual(
      [a.id, a2.id].sort(),
    );
    await h.pages.restorePage(h.ctx(), a.id);
    const live = (await h.pages.listPages(h.ctx(), a.spaceId)).map((p) => p.id);
    expect(live.sort()).toEqual([rootPageId, a.id, a1.id].sort());
    expect((await h.pages.getPage(h.ctx(), a2.id)).archivedAt).not.toBeNull();
  });

  test("a page under an archived parent cannot be restored or created", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const a = await h.pages.createPage(h.ctx(), { parentId: rootPageId });
    const a1 = await h.pages.createPage(h.ctx(), { parentId: a.id });
    await h.pages.archivePage(h.ctx(), a1.id);
    await h.pages.archivePage(h.ctx(), a.id);
    const restore = h.pages.restorePage(h.ctx(), a1.id);
    await expect(restore).rejects.toMatchObject({ code: PAGE_ERROR_CODES.parentArchived });
    const create = h.pages.createPage(h.ctx(), { parentId: a.id });
    await expect(create).rejects.toMatchObject({ code: PAGE_ERROR_CODES.parentArchived });
  });

  test("an archived page cannot be edited", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const a = await h.pages.createPage(h.ctx(), { parentId: rootPageId });
    await h.pages.archivePage(h.ctx(), a.id);
    const edit = h.pages.updatePage(h.ctx(), a.id, { title: "x" });
    await expect(edit).rejects.toMatchObject({ code: PAGE_ERROR_CODES.archived });
  });
});

describe("page body", () => {
  test("a doc write needs the version it started from and bumps it", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const body = docOf(paragraph("b1", "hello"));
    const missing = h.pages.updatePage(h.ctx(), rootPageId, { doc: body });
    await expect(missing).rejects.toBeInstanceOf(UnprocessableError);
    const saved = await h.pages.updatePage(h.ctx(), rootPageId, { doc: body, docVersion: 1 });
    expect(saved).toMatchObject({ docVersion: 2, doc: body });
    expect(h.audit.events.at(-1)?.summary).toEqual({ fields: ["doc"], docVersion: 2 });
  });

  test("a stale doc version is a conflict that names the current version", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const body = docOf(paragraph("b1", "hello"));
    await h.pages.updatePage(h.ctx(), rootPageId, { doc: body, docVersion: 1 });
    const stale = h.pages.updatePage(h.ctx(), rootPageId, { doc: body, docVersion: 1 });
    await expect(stale).rejects.toBeInstanceOf(ConflictError);
    await expect(stale).rejects.toMatchObject({
      code: PAGE_ERROR_CODES.versionConflict,
      detail: { currentVersion: 2 },
    });
    expect((await h.pages.getPage(h.ctx(), rootPageId)).docVersion).toBe(2);
  });

  test("renaming does not touch the doc version", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const renamed = await h.pages.updatePage(h.ctx(), rootPageId, { title: " Inbox " });
    expect(renamed).toMatchObject({ title: "Inbox", docVersion: 1 });
  });

  test("a body over the cap is refused with its own code", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const big = docOf(paragraph("b1", "x".repeat(PAGE_LIMITS.docMaxBytes)));
    const write = h.pages.updatePage(h.ctx(), rootPageId, { doc: big, docVersion: 1 });
    await expect(write).rejects.toMatchObject({ code: PAGE_ERROR_CODES.tooLarge });
  });

  test("a block id used twice is refused", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const twice = docOf(paragraph("b1", "a"), paragraph("b1", "b"));
    const write = h.pages.updatePage(h.ctx(), rootPageId, { doc: twice, docVersion: 1 });
    await expect(write).rejects.toBeInstanceOf(UnprocessableError);
  });
});

describe("page cap", () => {
  test("a workspace at the page cap cannot add a page or a space", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const full = PAGE_LIMITS.pagesPerWorkspace;
    const live = h.store.countLive;
    h.store.countLive = async () => full;
    const create = h.pages.createPage(h.ctx(), { parentId: rootPageId });
    await expect(create).rejects.toMatchObject({ code: PAGE_ERROR_CODES.quotaExceeded });
    const space = h.spaces.createSpace(h.ctx(), { name: "More" });
    await expect(space).rejects.toMatchObject({ code: PAGE_ERROR_CODES.quotaExceeded });
    h.store.countLive = live;
    await expect(h.pages.createPage(h.ctx(), { parentId: rootPageId })).resolves.toBeDefined();
  });

  test("restore counts the pages it brings back against the cap", async () => {
    const h = createPageHarness();
    const { rootPageId } = await spaceWithRoot(h);
    const a = await h.pages.createPage(h.ctx(), { parentId: rootPageId });
    await h.pages.archivePage(h.ctx(), a.id);
    h.store.countLive = async () => PAGE_LIMITS.pagesPerWorkspace;
    const restore = h.pages.restorePage(h.ctx(), a.id);
    await expect(restore).rejects.toMatchObject({ code: PAGE_ERROR_CODES.quotaExceeded });
  });
});

describe("ids", () => {
  test("a malformed id reads as not found", async () => {
    const h = createPageHarness();
    await expect(h.pages.getPage(h.ctx(), "not-a-uuid")).rejects.toBeInstanceOf(NotFoundError);
  });
});
