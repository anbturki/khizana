import { describe, expect, test } from "bun:test";
import { DEFAULT_PAGE_KIND } from "@khizana/shared/host";
import { act, screen, waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { TopBar } from "@/components/shell/top-bar";
import { json, stubFetch } from "@/test/fetch-stub";
import { setPathname, visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { PageScreen } from "./page-screen";

const SPACE = {
  id: "11111111-1111-4111-8111-111111111111",
  rootPageId: "22222222-2222-4222-8222-222222222222",
  name: "Notes",
  icon: null,
  accent: "teal",
  landingPageId: null,
};
const PAGE = "33333333-3333-4333-8333-333333333333";
const AT = "2026-11-09T10:00:00.000Z";

const DETAIL = {
  id: PAGE,
  spaceId: SPACE.id,
  parentId: SPACE.rootPageId,
  position: 0,
  title: "Plan",
  icon: null,
  kind: DEFAULT_PAGE_KIND,
  archivedAt: null,
  updatedAt: AT,
  doc: {
    type: "doc",
    content: [
      { type: "paragraph", attrs: { id: "p1" }, content: [{ type: "text", text: "Body" }] },
    ],
  },
  docVersion: 3,
  createdAt: AT,
  ancestors: [],
};

function editorOnScreen(): Editor {
  const element = document.querySelector(".ProseMirror");
  const editor = element !== null && "editor" in element ? element.editor : null;
  if (!(editor instanceof Editor)) throw new Error("no editor on screen");
  return editor;
}

describe("current links", () => {
  test("on a pinned space's page only that space's link is current, not the Pages section too", async () => {
    setPathname(`/team/pages/${SPACE.rootPageId}`);
    stubFetch((call) => {
      if (call.url.endsWith("/space-pins")) return json({ data: [SPACE] });
      return json({ data: [], hasMore: false, nextCursor: null });
    });
    renderWithProviders(<TopBar />);
    const pinned = await screen.findByRole("link", { name: "Notes" });
    await waitFor(() => expect(pinned.getAttribute("aria-current")).toBe("page"));
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });
});

describe("pickers", () => {
  test("the editor names the open list and the option the arrow keys are on", async () => {
    stubFetch((call) => {
      if (call.url.endsWith("/pages")) return json({ data: [] });
      if (call.url.includes("/links")) return json({ data: [], hasMore: false, nextCursor: null });
      return json(DETAIL);
    });
    visit(`/team/pages/${PAGE}?edit`);
    renderWithProviders(<PageScreen pageId={PAGE} />);
    await screen.findByText("Body");
    const editor = editorOnScreen();
    act(() => {
      editor
        .chain()
        .focus()
        .insertContentAt(editor.state.doc.content.size, { type: "paragraph" })
        .run();
      editor.commands.insertContent("/");
    });
    const list = await screen.findByRole("listbox", { name: "Insert a block" });
    const field = editor.view.dom;
    expect(field.getAttribute("aria-expanded")).toBe("true");
    expect(field.getAttribute("aria-controls")).toBe(list.id);
    const active = field.getAttribute("aria-activedescendant") ?? "";
    expect(document.getElementById(active)?.getAttribute("aria-selected")).toBe("true");
  });

  test("the keyboard moves the caret's block, and the block keeps its id", async () => {
    stubFetch((call) => {
      if (call.url.endsWith("/pages")) return json({ data: [] });
      if (call.url.includes("/links")) return json({ data: [], hasMore: false, nextCursor: null });
      return json(DETAIL);
    });
    visit(`/team/pages/${PAGE}?edit`);
    renderWithProviders(<PageScreen pageId={PAGE} />);
    await screen.findByText("Body");
    const editor = editorOnScreen();
    act(() => {
      editor.commands.insertContentAt(editor.state.doc.content.size, {
        type: "paragraph",
        attrs: { id: "p2" },
        content: [{ type: "text", text: "Second" }],
      });
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
      editor.commands.keyboardShortcut("Mod-Shift-ArrowUp");
    });
    const ids = editor.state.doc.content.content.map((block) => block.attrs.id);
    expect(ids).toEqual(["p2", "p1"]);
  });
});
