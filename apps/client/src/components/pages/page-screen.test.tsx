import { describe, expect, test } from "bun:test";
import { DEFAULT_PAGE_KIND, PAGE_ERROR_CODES } from "@khizana/shared/host";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { z } from "zod";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import { PageScreen } from "./page-screen";
import { PagesHome } from "./pages-home";

const SPACE = "11111111-1111-4111-8111-111111111111";
const ROOT = "22222222-2222-4222-8222-222222222222";
const PAGE = "33333333-3333-4333-8333-333333333333";
const AT = "2026-11-09T10:00:00.000Z";
const SAVE_WAIT = { timeout: 3_000 };
const savedBody = z.object({
  docVersion: z.number(),
  doc: z.object({ content: z.array(z.unknown()) }),
});

function treeItem(id: string, parentId: string | null, title: string) {
  return {
    id,
    spaceId: SPACE,
    parentId,
    position: 0,
    title,
    icon: null,
    kind: DEFAULT_PAGE_KIND,
    archivedAt: null,
    updatedAt: AT,
  };
}

const DETAIL = {
  ...treeItem(PAGE, ROOT, "Plan"),
  doc: {
    type: "doc",
    content: [
      { type: "paragraph", attrs: { id: "p1" }, content: [{ type: "text", text: "Body text" }] },
      { type: "mysteryBlock", attrs: { id: "m1", secret: 42 } },
    ],
  },
  docVersion: 3,
  createdAt: AT,
  ancestors: [{ id: ROOT, title: "Notes", icon: null }],
};

function isPatch(call: StubbedCall): boolean {
  return call.method === "PATCH";
}

function answer(call: StubbedCall, onPatch: (call: StubbedCall) => Response): Response {
  if (isPatch(call)) return onPatch(call);
  if (call.url.endsWith("/pages")) {
    return json({ data: [treeItem(ROOT, null, "Notes"), treeItem(PAGE, ROOT, "Plan")] });
  }
  return json(DETAIL);
}

function editorOnScreen(): Editor {
  const element = document.querySelector(".ProseMirror");
  const editor = element !== null && "editor" in element ? element.editor : null;
  if (!(editor instanceof Editor)) throw new Error("no editor on screen");
  return editor;
}

function typeIntoBody() {
  act(() => {
    editorOnScreen().commands.insertContentAt(1, "Edited ");
  });
}

describe("page screen states", () => {
  test("loading is announced while the page is fetched", async () => {
    stubFetch(() => new Promise<Response>(() => {}));
    renderWithProviders(<PageScreen pageId={PAGE} />);
    expect(await screen.findByRole("status")).toBeDefined();
  });

  test("a page of another workspace reads as not found, centred, with a way back", async () => {
    stubFetch(() =>
      json({ code: "not_found", message: "The requested resource was not found." }, 404),
    );
    renderWithProviders(<PageScreen pageId={PAGE} />);
    const title = await screen.findByText("Page not found");
    expect(title.closest(".justify-center")).not.toBeNull();
    expect(screen.getByRole("link", { name: "All spaces" })).toBeDefined();
  });

  test("a failed load is centred with a retry", async () => {
    stubFetch(() => json({ code: "internal", message: "Pages are unavailable." }, 500));
    renderWithProviders(<PageScreen pageId={PAGE} />);
    const alert = await screen.findByRole("alert");
    expect(alert.closest(".justify-center")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });

  test("a workspace with no spaces says so in the middle of the page", async () => {
    stubFetch(() => json({ data: [] }));
    renderWithProviders(<PagesHome />);
    const title = await screen.findByText("No spaces yet");
    expect(title.closest(".justify-center")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Create space" })).toBeDefined();
  });
});

describe("opening a page", () => {
  test("ids the editor fills in on open are not a change, so nothing is saved", async () => {
    const nested = {
      ...DETAIL,
      doc: {
        type: "doc",
        content: [
          {
            type: "bulletList",
            attrs: { id: "l1" },
            content: [
              {
                type: "listItem",
                content: [{ type: "paragraph", content: [{ type: "text", text: "Item" }] }],
              },
            ],
          },
        ],
      },
    };
    const calls = stubFetch((call) => {
      if (call.url.endsWith("/pages")) return json({ data: [] });
      if (call.url.includes("/links")) return json({ data: [], hasMore: false, nextCursor: null });
      return json(nested);
    });
    renderWithProviders(<PageScreen pageId={PAGE} />);
    expect(await screen.findByText("Item")).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    expect(calls.filter(isPatch)).toHaveLength(0);
  });
});

describe("page screen", () => {
  test("shows the path, the tree with the current page marked, and the body", async () => {
    stubFetch((call) => answer(call, () => json(DETAIL)));
    renderWithProviders(<PageScreen pageId={PAGE} />);
    expect(await screen.findByText("Body text")).toBeDefined();
    const path = screen.getByRole("navigation", { name: "Page path" });
    expect(path.textContent).toContain("Notes");
    const tree = await screen.findByRole("navigation", { name: "Pages in Notes" });
    fireEvent.click(within(tree).getByRole("button", { name: "Show pages in Notes" }));
    const current = tree.querySelector('[aria-current="page"]');
    expect(current?.textContent).toBe("Plan");
    expect(screen.getByText(/needs an app that is not installed/)).toBeDefined();
  });

  test("an edit saves with the loaded version and keeps the unknown block untouched", async () => {
    const calls = stubFetch((call) => answer(call, () => json({ ...DETAIL, docVersion: 4 })));
    renderWithProviders(<PageScreen pageId={PAGE} />);
    await screen.findByText("Body text");
    typeIntoBody();
    await waitFor(() => expect(calls.filter(isPatch)).toHaveLength(1), SAVE_WAIT);
    const sent = savedBody.parse(calls.find(isPatch)?.body);
    expect(sent.docVersion).toBe(3);
    expect(sent.doc.content[1]).toEqual(DETAIL.doc.content[1]);
  });

  test("a save that lost to a newer version asks; keeping mine writes over that version", async () => {
    let patches = 0;
    const conflict = {
      code: PAGE_ERROR_CODES.versionConflict,
      message: "The page changed since it was read.",
      detail: { currentVersion: 7 },
    };
    const calls = stubFetch((call) =>
      answer(call, () => {
        patches += 1;
        return patches === 1 ? json(conflict, 409) : json({ ...DETAIL, docVersion: 8 });
      }),
    );
    renderWithProviders(<PageScreen pageId={PAGE} />);
    await screen.findByText("Body text");
    typeIntoBody();
    expect(
      await screen.findByText("This page changed somewhere else", {}, SAVE_WAIT),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Keep my version" }));
    await waitFor(() => expect(calls.filter(isPatch)).toHaveLength(2), SAVE_WAIT);
    expect(calls.filter(isPatch)[1]?.body).toMatchObject({ docVersion: 7 });
    await waitFor(() => expect(screen.queryByText("This page changed somewhere else")).toBeNull());
  });
});
