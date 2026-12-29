import { describe, expect, test } from "bun:test";
import { createPageHarness } from "../testing/page-harness";

describe("a space and its root page share one name", () => {
  test("renaming the space renames its root page and reindexes it", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    await h.spaces.updateSpace(h.ctx(), space.id, { name: "Journal" });
    expect((await h.pages.getPage(h.ctx(), space.rootPageId)).title).toBe("Journal");
    expect(h.derived.saves.at(-1)).toMatchObject({ id: space.rootPageId, title: "Journal" });
  });

  test("renaming the root page renames the space; an empty title leaves the name", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    await h.pages.updatePage(h.ctx(), space.rootPageId, { title: "Ideas" });
    expect((await h.spaces.getSpace(h.ctx(), space.id)).name).toBe("Ideas");
    await h.pages.updatePage(h.ctx(), space.rootPageId, { title: "" });
    expect((await h.spaces.getSpace(h.ctx(), space.id)).name).toBe("Ideas");
  });

  test("renaming another page leaves the space alone", async () => {
    const h = createPageHarness();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const page = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId });
    await h.pages.updatePage(h.ctx(), page.id, { title: "Child" });
    expect((await h.spaces.getSpace(h.ctx(), space.id)).name).toBe("Notes");
  });
});
