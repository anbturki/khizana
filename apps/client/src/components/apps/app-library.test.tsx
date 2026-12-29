import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { WorkspaceOverlays } from "@/components/overlays/workspace-overlays";
import { type AppOpener, AppOpenerProvider } from "@/features/apps/app-opener";
import { stubApps } from "@/test/app-routes";
import { FIXTURE_ENTRY, installationOf } from "@/test/catalog-fixtures";
import { json, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders, TEAM_WORKSPACE } from "@/test/render";
import { AppLibrary } from "./app-library";

function renderLibrary(options: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(
    <>
      <AppLibrary />
      <WorkspaceOverlays />
    </>,
    options,
  );
}

async function openMenu(name: string) {
  const [trigger] = await screen.findAllByRole("button", { name });
  fireEvent.pointerDown(trigger as HTMLElement, { button: 0, ctrlKey: false });
}

describe("app library", () => {
  test("nothing on offer: a centred empty state", async () => {
    stubApps([], []);
    renderLibrary();
    expect(await screen.findByText("No apps available yet")).toBeDefined();
  });

  test("an owner adds an app, seeing each permission it asks for", async () => {
    stubApps([FIXTURE_ENTRY], []);
    renderLibrary();
    fireEvent.click(await screen.findByRole("button", { name: "Add Fixture" }));
    expect(await screen.findByText("Add its items to workspace search")).toBeDefined();
    expect(screen.getByText("Read links between items")).toBeDefined();
    expect(screen.getByText("Required")).toBeDefined();
  });

  test("Review on an app waiting for consent opens the review screen in the URL", async () => {
    const waiting = installationOf("fixture", "Fixture", {
      status: "needs_consent",
      accessible: false,
      shown: false,
      missingPermissions: ["files.read"],
    });
    stubApps([FIXTURE_ENTRY], [waiting]);
    renderLibrary();
    expect(await screen.findByText("Needs access: Read its own files")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Review access for Fixture" }));
    expect(window.location.search).toBe("?review=fixture");
    expect(await screen.findByRole("dialog", { name: "Review access for Fixture" })).toBeDefined();
  });

  test("an installed app opens in the host through the route that mounts it", async () => {
    stubApps([FIXTURE_ENTRY], [installationOf("fixture", "Fixture")]);
    const mounted: AppOpener = (slug, app) => `/${slug}/a/${app}`;
    renderWithProviders(
      <AppOpenerProvider value={mounted}>
        <AppLibrary />
      </AppOpenerProvider>,
    );
    const open = await screen.findByRole("link", { name: "Open Fixture in a new tab" });
    expect(open.getAttribute("href")).toBe("/team/a/fixture");
    expect(open.getAttribute("target")).toBeNull();
  });

  test("a member puts an opt-in app back in their navigation", async () => {
    const optIn = installationOf("fixture", "Fixture", {
      activationPolicy: "opt_in",
      shown: false,
    });
    const calls = stubApps([FIXTURE_ENTRY], [optIn]);
    renderLibrary({ workspace: { ...TEAM_WORKSPACE, role: "editor" } });
    await openMenu("Options for Fixture");
    fireEvent.click(await screen.findByRole("menuitem", { name: /Show in my navigation/ }));
    await screen.findByText("Fixture");
    const choice = calls.find((call) => call.method === "PUT");
    expect(new URL(choice?.url ?? "").pathname).toBe(
      "/api/workspaces/w1/installations/fixture/choice",
    );
    expect(choice?.body).toEqual({ choice: "shown" });
  });

  test("an editor sees status only, with the reason", async () => {
    stubApps([FIXTURE_ENTRY], [installationOf("fixture", "Fixture")]);
    renderLibrary({ workspace: { ...TEAM_WORKSPACE, role: "editor" } });
    expect(await screen.findByText("Installed")).toBeDefined();
    expect(screen.getByText("Only owners can install and change apps.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Add Fixture" })).toBeNull();
  });

  test("a failed catalog load shows the error", async () => {
    stubFetch(() => json({ message: "Catalog offline." }, 500));
    renderLibrary();
    expect(await screen.findByText("Catalog offline.")).toBeDefined();
  });
});
