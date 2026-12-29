import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { WorkspaceOverlays } from "@/components/overlays/workspace-overlays";
import { json, stubFetch } from "@/test/fetch-stub";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders, TEAM_WORKSPACE } from "@/test/render";

function list(data: unknown[]) {
  return { object: "list", data, hasMore: false, nextCursor: null };
}

const MEMBERS = [
  {
    id: "m1",
    userId: "u1",
    name: "Sam",
    email: "sam@example.test",
    role: "owner",
    joinedAt: "2026-11-01T00:00:00Z",
  },
  {
    id: "m2",
    userId: "u2",
    name: "Maya",
    email: "maya@example.test",
    role: "viewer",
    joinedAt: "2026-11-02T00:00:00Z",
  },
];

function stubSettings() {
  return stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (path.endsWith("/members")) return json(list(MEMBERS));
    if (path.includes("invitation")) return json([]);
    if (path.endsWith("/mcp-connections")) {
      return json({
        items: [{ id: "c1", name: "Laptop", scopes: ["read"], createdAt: "2026-11-01T00:00:00Z" }],
      });
    }
    if (path.endsWith("/notification_settings")) {
      return json({
        data: [
          { app: "fixture", category: "all", channel: "email", enabled: true },
          { app: "fixture", category: "agent_activity", channel: "email", enabled: true },
        ],
      });
    }
    if (call.method !== "GET") return json({});
    return json(list([]));
  });
}

function openAt(url: string) {
  const calls = stubSettings();
  visit(url);
  renderWithProviders(<WorkspaceOverlays />);
  return calls;
}

describe("settings dialog", () => {
  test("a link opens the named section; switching replaces it and keeps other params", async () => {
    openAt("/team?x=1&settings=members");
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    expect(await dialog.findByText("Maya")).toBeDefined();
    const before = window.history.length;
    const [desktopNav] = dialog.getAllByRole("navigation", { name: "Settings sections" });
    fireEvent.click(
      within(desktopNav as HTMLElement).getByRole("button", { name: "Connected agents" }),
    );
    expect(window.location.search).toBe("?x=1&settings=agents");
    expect(window.history.length).toBe(before);
    expect(await dialog.findByRole("cell", { name: /Laptop/ })).toBeDefined();
    expect(dialog.getByRole("cell", { name: "Read only" })).toBeDefined();
  });

  test("an unknown section opens General on wide screens, with the section list", async () => {
    openAt("/team?settings=billing");
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    expect(dialog.getByRole("heading", { level: 2, name: "General" })).toBeDefined();
    const [desktopNav] = dialog.getAllByRole("navigation", { name: "Settings sections" });
    expect(
      within(desktopNav as HTMLElement)
        .getByRole("button", { name: "General" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  test("searching narrows the sections", async () => {
    openAt("/team?settings=general");
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    const [desktopNav] = dialog.getAllByRole("navigation", { name: "Settings sections" });
    const nav = within(desktopNav as HTMLElement);
    fireEvent.change(nav.getByRole("searchbox", { name: "Search settings" }), {
      target: { value: "noti" },
    });
    expect(nav.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Notifications",
      "Sign out",
    ]);
  });

  test("an owner still changes a member's role from the members section", async () => {
    const calls = openAt("/team?settings=members");
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    expect(await dialog.findByRole("combobox", { name: "Role for Maya" })).toBeDefined();
    expect(dialog.getByRole("button", { name: "Remove Maya" })).toBeDefined();
    expect(calls.some((call) => new URL(call.url).pathname.endsWith("/members"))).toBe(true);
  });

  test("a category switch saves that category alone", async () => {
    const calls = openAt("/team?settings=notifications");
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    fireEvent.click(await dialog.findByRole("switch", { name: "fixture, Agent activity: Email" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    const put = calls.find((call) => call.method === "PUT");
    expect(put?.body).toEqual({
      app: "fixture",
      category: "agent_activity",
      channel: "email",
      enabled: false,
    });
  });

  test("notification switches save through the existing settings route", async () => {
    const calls = openAt("/team?settings=notifications");
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    fireEvent.click(await dialog.findByRole("switch", { name: "fixture: Email" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    const put = calls.find((call) => call.method === "PUT");
    expect(put?.body).toEqual({
      app: "fixture",
      category: "all",
      channel: "email",
      enabled: false,
    });
  });

  test("closing removes only its own parameter", async () => {
    openAt("/team?x=1&settings=general");
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    fireEvent.click(dialog.getByRole("button", { name: "Close settings" }));
    await waitFor(() => expect(window.location.search).toBe("?x=1"));
  });

  test("a member sees the same sections", async () => {
    stubSettings();
    visit("/team?settings=general");
    renderWithProviders(<WorkspaceOverlays />, {
      workspace: { ...TEAM_WORKSPACE, role: "viewer" },
    });
    const dialog = within(await screen.findByRole("dialog", { name: /Settings/ }));
    expect(dialog.getByText("Viewer")).toBeDefined();
  });
});
