import { describe, expect, test } from "bun:test";
import type { PageDoc } from "@khizana/shared/host";
import { createPageHarness } from "../testing/page-harness";

const BODY: PageDoc = {
  type: "doc",
  content: [{ type: "paragraph", attrs: { id: "b1" }, content: [{ type: "text", text: "hi" }] }],
};

describe("derived page data", () => {
  test("every committed write of title or body is derived from what was saved", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const page = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId, title: "Plan" });
    await h.pages.updatePage(h.ctx(), page.id, { doc: BODY, docVersion: 1 });
    expect(h.derived.saves.map((source) => source.id)).toEqual([
      space.rootPageId,
      page.id,
      page.id,
    ]);
    expect(h.derived.saves.at(-1)).toMatchObject({ title: "Plan", doc: BODY });
  });

  test("a refused write derives nothing", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const saves = h.derived.saves.length;
    await h.pages.updatePage(h.ctx(), space.rootPageId, { doc: BODY, docVersion: 1 });
    const stale = h.pages.updatePage(h.ctx(), space.rootPageId, { doc: BODY, docVersion: 1 });
    await expect(stale).rejects.toBeDefined();
    expect(h.derived.saves).toHaveLength(saves + 1);
  });

  test("archive passes the whole subtree; restore passes what came back", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const a = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId });
    const a1 = await h.pages.createPage(h.ctx(), { parentId: a.id });
    await h.pages.archivePage(h.ctx(), a.id);
    expect(h.derived.archives).toEqual([[a.id, a1.id]]);
    await h.pages.restorePage(h.ctx(), a.id);
    expect(h.derived.restores).toEqual([[a.id, a1.id]]);
  });

  test("archiving what is already in the trash derives nothing more", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const a = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId });
    await h.pages.archivePage(h.ctx(), a.id);
    await h.pages.archivePage(h.ctx(), a.id);
    expect(h.derived.archives).toEqual([[a.id], []]);
  });
});
