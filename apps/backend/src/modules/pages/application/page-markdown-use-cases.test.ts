import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import { PAGE_ERROR_CODES, type PageDoc } from "@khizana/shared/host";
import { createPageHarness, type PageHarness, USERS } from "../testing/page-harness";
import { requireDoc } from "./page-kinds/resolve-kind";
import { PAGE_EDIT_KINDS } from "./page-markdown-use-cases";

const BODY: PageDoc = {
  type: "doc",
  content: [
    { type: "paragraph", attrs: { id: "a" }, content: [{ type: "text", text: "first" }] },
    { type: "paragraph", attrs: { id: "b" }, content: [{ type: "text", text: "second" }] },
  ],
};

async function pageWith(h: PageHarness, doc: PageDoc) {
  const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
  await h.pages.updatePage(h.ctx(), space.rootPageId, { doc, docVersion: 1 });
  return space;
}

const markdownOf = (view: { projection: { blocks: readonly { markdown: string | null }[] } }) =>
  view.projection.blocks.map((block) => block.markdown);

describe("page markdown", () => {
  test("reads a page as markdown blocks with their ids", async () => {
    const h = createPageHarness();
    const { rootPageId } = await pageWith(h, BODY);
    const view = await h.pages.getPageMarkdown(h.ctx(), rootPageId);
    expect(view.projection.blocks.map((block) => [block.id, block.markdown])).toEqual([
      ["a", "first"],
      ["b", "second"],
    ]);
  });

  test("append, insert after and replace address blocks by id; ids of the rest stay", async () => {
    const h = createPageHarness();
    const { rootPageId } = await pageWith(h, BODY);
    const view = await h.pages.editPage(h.ctx(), rootPageId, [
      { kind: PAGE_EDIT_KINDS.append, markdown: "# end" },
      { kind: PAGE_EDIT_KINDS.insertAfter, blockId: "a", markdown: "- one" },
      { kind: PAGE_EDIT_KINDS.replaceBlock, blockId: "b", markdown: "**bold**" },
      { kind: PAGE_EDIT_KINDS.rename, title: "Renamed" },
    ]);
    expect(markdownOf(view)).toEqual(["first", "* one", "**bold**", "# end"]);
    expect(view.page.title).toBe("Renamed");
    expect(requireDoc(view.page).content[0]?.attrs.id).toBe("a");
    expect(view.page.docVersion).toBe(3);
  });

  test("a rename alone leaves the body and its version alone", async () => {
    const h = createPageHarness();
    const { rootPageId } = await pageWith(h, BODY);
    const view = await h.pages.editPage(h.ctx(), rootPageId, [
      { kind: PAGE_EDIT_KINDS.rename, title: "Only the title" },
    ]);
    expect(view.page.docVersion).toBe(2);
  });

  test("an unknown block id is refused and nothing is saved", async () => {
    const h = createPageHarness();
    const { rootPageId } = await pageWith(h, BODY);
    const edit = h.pages.editPage(h.ctx(), rootPageId, [
      { kind: PAGE_EDIT_KINDS.replaceBlock, blockId: "zzz", markdown: "x" },
    ]);
    await expect(edit).rejects.toBeInstanceOf(UnprocessableError);
    expect((await h.pages.getPage(h.ctx(), rootPageId)).docVersion).toBe(2);
  });

  test("a full-body replace is refused while the page holds a block markdown cannot carry", async () => {
    const h = createPageHarness();
    const unknown: PageDoc = {
      type: "doc",
      content: [...BODY.content, { type: "formField", attrs: { id: "f", label: "Email" } }],
    };
    const { rootPageId } = await pageWith(h, unknown);
    const replace = h.pages.editPage(h.ctx(), rootPageId, [
      { kind: PAGE_EDIT_KINDS.replaceAll, markdown: "flat" },
    ]);
    await expect(replace).rejects.toBeInstanceOf(ConflictError);
    await expect(replace).rejects.toMatchObject({ code: PAGE_ERROR_CODES.markdownWouldLose });
    const kept = await h.pages.getPage(h.ctx(), rootPageId);
    expect(requireDoc(kept).content.at(-1)).toEqual({
      type: "formField",
      attrs: { id: "f", label: "Email" },
    });
  });

  test("a full-body replace goes through when every block has a markdown form", async () => {
    const h = createPageHarness();
    const { rootPageId } = await pageWith(h, BODY);
    const view = await h.pages.editPage(h.ctx(), rootPageId, [
      { kind: PAGE_EDIT_KINDS.replaceAll, markdown: "new body" },
    ]);
    expect(markdownOf(view)).toEqual(["new body"]);
  });

  test("a viewer cannot edit", async () => {
    const h = createPageHarness();
    const { rootPageId } = await pageWith(h, BODY);
    const edit = h.pages.editPage(h.ctx(USERS.viewer), rootPageId, [
      { kind: PAGE_EDIT_KINDS.append, markdown: "x" },
    ]);
    await expect(edit).rejects.toBeDefined();
  });
});

describe("notes", () => {
  test("a note lands on the first pinned space's landing page, else the oldest space", async () => {
    const h = createPageHarness();
    const first = await h.spaces.createSpace(h.ctx(), { name: "First" });
    h.advance(1);
    const second = await h.spaces.createSpace(h.ctx(), { name: "Second" });
    const target = await h.pages.createPage(h.ctx(), {
      parentId: second.rootPageId,
      title: "Inbox",
    });
    await h.spaces.updateSpace(h.ctx(), second.id, { landingPageId: target.id });

    expect(await h.pages.appendNote(h.ctx(), "buy milk")).toEqual({
      pageId: first.rootPageId,
      title: "First",
    });
    await h.spaces.pinSpace(h.ctx(), second.id);
    expect((await h.pages.appendNote(h.ctx(), "call mum")).pageId).toBe(target.id);
    const inbox = await h.pages.getPageMarkdown(h.ctx(), target.id);
    expect(markdownOf(inbox)).toEqual(["call mum"]);
  });

  test("with no space yet, a note is refused as not found", async () => {
    const h = createPageHarness();
    const note = h.pages.appendNote(h.ctx(), "lost");
    await expect(note).rejects.toBeInstanceOf(NotFoundError);
    await expect(note).rejects.toMatchObject({ code: PAGE_ERROR_CODES.noSpace });
  });
});
