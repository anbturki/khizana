import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { WorkspaceOverlays } from "@/components/overlays/workspace-overlays";
import { stubApps } from "@/test/app-routes";
import { FIXTURE_ENTRY, installationOf } from "@/test/catalog-fixtures";
import { renderWithProviders, TEAM_WORKSPACE } from "@/test/render";
import { AppOptions } from "./app-options";

function renderOptions(
  installation = installationOf("fixture", "Fixture"),
  role = TEAM_WORKSPACE.role,
) {
  const calls = stubApps([FIXTURE_ENTRY], [installation]);
  renderWithProviders(
    <>
      <AppOptions installation={installation} triggerClassName="" />
      <WorkspaceOverlays />
    </>,
    { workspace: { ...TEAM_WORKSPACE, role } },
  );
  return calls;
}

function openPopover() {
  const [desktop] = screen.getAllByRole("button", { name: "Options for Fixture" });
  fireEvent.pointerDown(desktop as HTMLElement, { button: 0, ctrlKey: false });
}

describe("app options", () => {
  test("the popover says what each option does; owners also get Uninstall", async () => {
    renderOptions();
    openPopover();
    expect(await screen.findByRole("menuitem", { name: /Hide from my navigation/ })).toBeDefined();
    expect(
      screen.getByText("Access stays the same. Hidden from your menus, agent tools and Telegram."),
    ).toBeDefined();
    expect(
      screen.getByRole("menuitem", { name: /See and change what Fixture can reach/ }),
    ).toBeDefined();
    expect(screen.getAllByRole("menuitem", { name: /Uninstall/ })).toHaveLength(2);
  });

  test("an app the workspace requires keeps Hide, disabled, with the reason", async () => {
    const calls = renderOptions(
      installationOf("fixture", "Fixture", { activationPolicy: "required" }),
      "editor",
    );
    openPopover();
    const hide = await screen.findByRole("menuitem", { name: /Hide from my navigation/ });
    expect(hide.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Your workspace owner requires Fixture.")).toBeDefined();
    fireEvent.click(hide);
    expect(calls.filter((call) => call.method !== "GET")).toHaveLength(0);
    expect(screen.queryByRole("menuitem", { name: /Uninstall/ })).toBeNull();
  });

  test("Permissions opens the review screen through the URL", async () => {
    renderOptions();
    openPopover();
    fireEvent.click(await screen.findByRole("menuitem", { name: /Permissions/ }));
    await waitFor(() => expect(window.location.search).toBe("?review=fixture"));
    expect(await screen.findByRole("dialog", { name: "Review access for Fixture" })).toBeDefined();
  });

  test("on a phone the options are a sheet in the URL, and Back closes it", async () => {
    renderOptions();
    const [, phone] = screen.getAllByRole("button", { name: "Options for Fixture" });
    fireEvent.click(phone as HTMLElement);
    expect(window.location.search).toBe("?options=fixture");
    expect(await screen.findByRole("dialog", { name: "Options for Fixture" })).toBeDefined();
    window.history.back();
    await waitFor(() => expect(window.location.search).toBe(""));
    await waitFor(() => expect(phone?.getAttribute("aria-expanded")).toBe("false"));
  });
});
