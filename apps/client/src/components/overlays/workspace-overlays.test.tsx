import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { stubApps } from "@/test/app-routes";
import { FIXTURE_ENTRY, installationOf } from "@/test/catalog-fixtures";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { WorkspaceOverlays } from "./workspace-overlays";

describe("workspace overlays", () => {
  test("Ctrl+K opens the spotlight; typing replaces the query; Escape closes it", async () => {
    stubApps([FIXTURE_ENTRY], [installationOf("fixture", "Fixture")]);
    visit("/team?x=1");
    renderWithProviders(<WorkspaceOverlays />);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const input = await screen.findByRole("combobox", { name: "Search everything in Team" });
    expect(window.location.search).toBe("?x=1&search=");
    const before = window.history.length;
    fireEvent.change(input, { target: { value: "fix" } });
    expect(window.location.search).toBe("?x=1&search=fix");
    expect(window.history.length).toBe(before);
    expect(await screen.findByRole("option", { name: /Fix\s*ture/ })).toBeDefined();
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    expect(window.location.search).toBe("?x=1");
  });

  test("a link to an app the catalog does not have opens the add apps browse view", async () => {
    stubApps([FIXTURE_ENTRY], []);
    visit("/team?add-apps=nope");
    renderWithProviders(<WorkspaceOverlays />);
    expect(await screen.findByRole("dialog", { name: "Add apps" })).toBeDefined();
    expect(await screen.findByRole("button", { name: "Fixture" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 2, name: "Add apps" })).toBeDefined();
  });

  test("a link to an app opens its detail pane", async () => {
    stubApps([FIXTURE_ENTRY], []);
    visit("/team?add-apps=fixture");
    renderWithProviders(<WorkspaceOverlays />);
    expect(await screen.findByRole("heading", { level: 2, name: "Fixture" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Add to Team" })).toBeDefined();
    expect(screen.getByRole("button", { name: "All apps" })).toBeDefined();
  });
});
