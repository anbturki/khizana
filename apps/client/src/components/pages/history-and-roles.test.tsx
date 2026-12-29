import { describe, expect, test } from "bun:test";
import { DEFAULT_PAGE_KIND } from "@khizana/shared/host";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders, TEAM_WORKSPACE } from "@/test/render";
import { PageHistoryDialog } from "./page-history-dialog";
import { PageScreen } from "./page-screen";

const PAGE = "33333333-3333-4333-8333-333333333333";
const ROOT = "22222222-2222-4222-8222-222222222222";
const SPACE = "11111111-1111-4111-8111-111111111111";
const AT = "2026-11-09T10:00:00.000Z";

const DETAIL = {
  id: PAGE,
  spaceId: SPACE,
  parentId: ROOT,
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
  ancestors: [{ id: ROOT, title: "Notes", icon: null }],
};

describe("page history", () => {
  test("lists versions newest first and restores an earlier one", async () => {
    const calls = stubFetch((call) => {
      if (call.method === "POST") return json({ ...DETAIL, docVersion: 4 });
      return json({
        data: [
          { version: 3, actorId: "u1", createdAt: AT },
          { version: 1, actorId: "u1", createdAt: AT },
        ],
      });
    });
    let restored = false;
    renderWithProviders(
      <PageHistoryDialog
        canRestore
        currentVersion={3}
        onClose={() => {}}
        onRestored={() => {
          restored = true;
        }}
        pageId={PAGE}
      />,
    );
    expect(await screen.findByText("Version 3")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Restore version 3" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Restore version 1" }));
    await waitFor(() => expect(restored).toBe(true));
    const post = calls.find((call) => call.method === "POST");
    expect(new URL(post?.url ?? "").pathname).toBe(
      `/api/workspaces/w1/pages/${PAGE}/versions/1/restore`,
    );
  });

  test("a member who may only read sees no restore button", async () => {
    stubFetch(() => json({ data: [{ version: 1, actorId: "u1", createdAt: AT }] }));
    renderWithProviders(
      <PageHistoryDialog
        canRestore={false}
        currentVersion={2}
        onClose={() => {}}
        onRestored={() => {}}
        pageId={PAGE}
      />,
    );
    expect(await screen.findByText("Version 1")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Restore version/ })).toBeNull();
  });
});

describe("a page in the trash", () => {
  test("opens read-only with a notice and a restore button", async () => {
    const calls = stubFetch((call) => {
      if (call.method === "POST") return json({ ...DETAIL, archivedAt: null });
      if (call.url.endsWith("/pages")) return json({ data: [] });
      if (call.url.includes("/links")) return json({ data: [], hasMore: false, nextCursor: null });
      return json({ ...DETAIL, archivedAt: AT });
    });
    renderWithProviders(<PageScreen pageId={PAGE} />);
    expect(await screen.findByText("This page is in the trash")).toBeDefined();
    expect(document.querySelector(".ProseMirror")?.getAttribute("contenteditable")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() =>
      expect(calls.some((call) => call.url.endsWith(`/pages/${PAGE}/restore`))).toBe(true),
    );
  });
});

describe("a viewer on a page", () => {
  test("reads the body but cannot type, rename or add pages", async () => {
    stubFetch((call) => {
      if (call.url.endsWith("/pages")) return json({ data: [] });
      if (call.url.endsWith("/space-pins") || call.url.endsWith("/spaces"))
        return json({ data: [] });
      if (call.url.includes("/links")) return json({ data: [], hasMore: false, nextCursor: null });
      return json(DETAIL);
    });
    visit(`/team/pages/${PAGE}?edit`);
    renderWithProviders(<PageScreen pageId={PAGE} />, {
      workspace: { ...TEAM_WORKSPACE, role: "viewer" },
    });
    expect(await screen.findByText("Body")).toBeDefined();
    const body = document.querySelector(".ProseMirror");
    expect(body?.getAttribute("contenteditable")).toBe("false");
    expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "Page mode" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add a page inside" })).toBeNull();
    expect(screen.getByRole("button", { name: "History" })).toBeDefined();
  });
});
