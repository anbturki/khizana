import { describe, expect, test } from "bun:test";
import { createPageHarness } from "../testing/page-harness";

describe("tree changes lock their space", () => {
  test("create, archive and restore lock the page's space; a move across spaces locks both in id order", async () => {
    const h = createPageHarness();
    const one = await h.spaces.createSpace(h.ctx(), { name: "One" });
    h.advance(1);
    const two = await h.spaces.createSpace(h.ctx(), { name: "Two" });

    const before = h.store.locks.length;
    const page = await h.pages.createPage(h.ctx(), { parentId: one.rootPageId });
    expect(h.store.locks.slice(before)).toEqual([[one.id]]);

    const beforeMove = h.store.locks.length;
    await h.pages.movePage(h.ctx(), page.id, { parentId: two.rootPageId });
    expect(h.store.locks.slice(beforeMove)).toEqual([[one.id, two.id].sort()]);

    const beforeArchive = h.store.locks.length;
    await h.pages.archivePage(h.ctx(), page.id);
    await h.pages.restorePage(h.ctx(), page.id);
    expect(h.store.locks.slice(beforeArchive)).toEqual([[two.id], [two.id]]);
  });
});
