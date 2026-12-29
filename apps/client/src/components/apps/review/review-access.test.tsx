import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { WorkspaceOverlays } from "@/components/overlays/workspace-overlays";
import type { CatalogEntry } from "@/features/apps/api";
import { stubApps } from "@/test/app-routes";
import { FIXTURE_ENTRY, installationOf } from "@/test/catalog-fixtures";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders, TEAM_WORKSPACE } from "@/test/render";

const ENTRY: CatalogEntry = {
  ...FIXTURE_ENTRY,
  version: "1.1.0",
  permissions: {
    required: ["search.write", "files.read"],
    optional: ["notify.send", "references.write"],
  },
};

const WAITING = installationOf("fixture", "Fixture", {
  status: "needs_consent",
  accessible: false,
  shown: false,
  availableVersion: "1.1.0",
  grantedPermissions: ["search.write", "notify.send"],
  missingPermissions: ["files.read"],
});

const INSTALLED = installationOf("fixture", "Fixture", {
  grantedPermissions: ["search.write", "files.read", "notify.send"],
});

async function openReview(installation = WAITING, role = TEAM_WORKSPACE.role) {
  const calls = stubApps([ENTRY], [installation]);
  visit("/team/apps?keep=1&review=fixture");
  renderWithProviders(<WorkspaceOverlays />, { workspace: { ...TEAM_WORKSPACE, role } });
  const dialog = await screen.findByRole("dialog", { name: "Review access for Fixture" });
  return { calls, dialog: within(dialog) };
}

const posts = (calls: ReturnType<typeof stubApps>) =>
  calls
    .filter((call) => call.method === "POST")
    .map((call) => [new URL(call.url).pathname.split("/").at(-1), call.body]);

describe("review access", () => {
  test("required permissions are marked granted or new, and the pause is explained", async () => {
    const { dialog } = await openReview();
    expect(
      dialog.getByText(
        "Version 1.1.0 needs one more permission. Fixture stays paused until you allow it.",
      ),
    ).toBeDefined();
    const required = within(dialog.getByRole("list", { name: "Required" }));
    expect(required.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "SearchShow Fixture items in Team search.Granted",
      "FilesRead files saved in Fixture.New",
    ]);
  });

  test("optional permissions are real checkboxes, ticked when granted", async () => {
    const { dialog } = await openReview();
    const notifications = dialog.getByRole("checkbox", { name: /Notifications/ });
    const links = dialog.getByRole("checkbox", { name: /Links/ });
    expect((notifications as HTMLInputElement).checked).toBe(true);
    expect((links as HTMLInputElement).checked).toBe(false);
  });

  test("Allow and continue grants the missing ones and the newly ticked, and revokes the unticked", async () => {
    const { calls, dialog } = await openReview();
    fireEvent.click(dialog.getByRole("checkbox", { name: /Links/ }));
    fireEvent.click(dialog.getByRole("checkbox", { name: /Notifications/ }));
    fireEvent.click(dialog.getByRole("button", { name: "Allow and continue" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(2));
    expect(posts(calls)).toEqual([
      ["grant", { permissions: ["files.read", "references.write"] }],
      ["revoke", { permissions: ["notify.send"] }],
    ]);
  });

  test("opened from Permissions, the form saves only what changed", async () => {
    const { calls, dialog } = await openReview(INSTALLED);
    const save = dialog.getByRole("button", { name: "Save" });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(dialog.getByRole("checkbox", { name: /Notifications/ }));
    fireEvent.click(save);
    await waitFor(() =>
      expect(posts(calls)).toEqual([["revoke", { permissions: ["notify.send"] }]]),
    );
  });

  test("a member sees the same lists, read only, with no way to change them", async () => {
    const { dialog } = await openReview(WAITING, "editor");
    expect(dialog.getByText(/stays paused until an owner allows it/)).toBeDefined();
    for (const box of dialog.getAllByRole("checkbox")) {
      expect((box as HTMLInputElement).disabled).toBe(true);
    }
    expect(dialog.queryByRole("button", { name: "Allow and continue" })).toBeNull();
    expect(dialog.getAllByRole("button", { name: "Close" })).toHaveLength(2);
  });

  test("closing removes only its own parameter from the URL", async () => {
    const { dialog } = await openReview(INSTALLED);
    fireEvent.click(dialog.getAllByRole("button", { name: "Close" })[0] as HTMLElement);
    await waitFor(() => expect(window.location.search).toBe("?keep=1"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("an unknown app in the URL opens nothing", async () => {
    stubApps([ENTRY], [INSTALLED]);
    visit("/team?review=nope");
    renderWithProviders(<WorkspaceOverlays />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
