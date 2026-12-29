import { describe, expect, test } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { setPathname } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { WorkspaceShell } from "./workspace-shell";

function unread(count: number) {
  const data = Array.from({ length: count }, (_, index) => ({
    id: `n${index}`,
    app: "fixture",
    title: "Hello",
    body: "",
    createdAt: "2026-11-01T10:00:00.000Z",
    readAt: null,
  }));
  return { object: "list", data, hasMore: false, nextCursor: null };
}

function navs() {
  return screen.getAllByRole("navigation", { name: "Main" });
}

describe("workspace shell", () => {
  test("the current section is marked on both bars, with no other link current", async () => {
    stubFetch(() => json(unread(0)));
    setPathname("/team/pages");
    renderWithProviders(<WorkspaceShell>page</WorkspaceShell>);
    for (const nav of navs()) {
      const current = within(nav)
        .getAllByRole("link")
        .filter((link) => link.getAttribute("aria-current") === "page");
      expect(current.map((link) => link.textContent)).toEqual(["Pages"]);
    }
  });

  test("unread notifications show as a count in the top bar", async () => {
    stubFetch(() => json(unread(3)));
    setPathname("/team");
    renderWithProviders(<WorkspaceShell>page</WorkspaceShell>);
    const [topBar] = navs();
    expect(await within(topBar as HTMLElement).findByText("3 unread")).toBeDefined();
    expect(screen.getByRole("link", { name: "Notifications, 3 unread" })).toBeDefined();
  });

  test("Settings and You open the settings dialog; the content is skippable to", async () => {
    stubFetch(() => json(unread(0)));
    setPathname("/team");
    renderWithProviders(<WorkspaceShell>page</WorkspaceShell>);
    expect(screen.getAllByRole("button", { name: "Account menu for Sam" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Skip to content" }).getAttribute("href")).toBe(
      "#content",
    );

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(window.location.search).toBe("?settings=general");
    expect(await screen.findByRole("dialog", { name: /Settings/ })).toBeDefined();
  });
});
