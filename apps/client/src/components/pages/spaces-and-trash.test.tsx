import { describe, expect, test } from "bun:test";
import { DEFAULT_PAGE_KIND } from "@khizana/shared/host";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { PinnedSpaces } from "@/components/home/pinned-spaces";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import { SpaceSettingsDialog } from "./space-settings-dialog";
import { SpaceToolbar } from "./space-toolbar";
import { TrashDialog } from "./trash-dialog";

const SPACE = {
  id: "11111111-1111-4111-8111-111111111111",
  rootPageId: "22222222-2222-4222-8222-222222222222",
  name: "Notes",
  icon: "📓",
  accent: "teal",
  landingPageId: null,
};
const LANDING = "33333333-3333-4333-8333-333333333333";
const AT = "2026-11-09T10:00:00.000Z";

function treeItem(id: string, parentId: string | null, title: string) {
  return {
    id,
    spaceId: SPACE.id,
    parentId,
    position: 0,
    title,
    icon: null,
    kind: DEFAULT_PAGE_KIND,
    archivedAt: AT,
    updatedAt: AT,
  };
}

function by(method: string, path: string) {
  return (call: StubbedCall) => call.method === method && new URL(call.url).pathname.endsWith(path);
}

describe("pinned spaces on home", () => {
  test("nothing shows until a space is pinned; a pin opens its landing page", async () => {
    stubFetch(() => json({ data: [{ ...SPACE, landingPageId: LANDING }] }));
    renderWithProviders(<PinnedSpaces />);
    const tile = await screen.findByRole("link", { name: /Notes/ });
    expect(tile.getAttribute("href")).toBe(`/team/pages/${LANDING}`);
    expect(screen.getByRole("heading", { name: "Your spaces" })).toBeDefined();
  });

  test("an empty pin list renders nothing", async () => {
    const calls = stubFetch(() => json({ data: [] }));
    const { container } = renderWithProviders(<PinnedSpaces />);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(container.textContent).toBe("");
  });
});

describe("space toolbar", () => {
  test("pinning puts the space in the member's pins", async () => {
    let pinned = false;
    const calls = stubFetch((call) => {
      if (by("PUT", `/space-pins/${SPACE.id}`)(call)) pinned = true;
      if (new URL(call.url).pathname.endsWith("/space-pins")) {
        return json({ data: pinned ? [SPACE] : [] });
      }
      if (call.method === "PUT") return json({ data: [SPACE] });
      return json({ data: [SPACE] });
    });
    renderWithProviders(<SpaceToolbar spaceId={SPACE.id} />);
    const pin = await screen.findByRole("button", { name: "Pin Notes to home" });
    await waitFor(() => expect(pin.hasAttribute("disabled")).toBe(false));
    expect(pin.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(pin);
    await waitFor(() => expect(calls.some(by("PUT", `/space-pins/${SPACE.id}`))).toBe(true));
    await waitFor(() => expect(pin.getAttribute("aria-pressed")).toBe("true"));
  });
});

describe("trash", () => {
  test("lists what is in the trash and restores a page", async () => {
    const calls = stubFetch((call) => {
      if (call.method === "POST") return json({ ...treeItem("p1", SPACE.rootPageId, "Plan") });
      return json({ data: [treeItem("p1", SPACE.rootPageId, "Plan")] });
    });
    renderWithProviders(<TrashDialog onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore Plan" }));
    await waitFor(() => expect(calls.some(by("POST", "/pages/p1/restore"))).toBe(true));
  });

  test("an empty trash says so", async () => {
    stubFetch(() => json({ data: [] }));
    renderWithProviders(<TrashDialog onClose={() => {}} />);
    expect(await screen.findByText("The trash is empty")).toBeDefined();
  });
});

describe("space settings", () => {
  test("saving sends the accent and landing page the member chose", async () => {
    const calls = stubFetch((call) => {
      if (call.method === "PATCH") return json({ ...SPACE, accent: "rose" });
      return json({ data: [{ ...treeItem(SPACE.rootPageId, null, "Notes"), archivedAt: null }] });
    });
    let closed = false;
    renderWithProviders(
      <SpaceSettingsDialog
        onClose={() => {
          closed = true;
        }}
        space={{ ...SPACE, accent: "teal" }}
      />,
    );
    fireEvent.click(await screen.findByRole("radio", { name: "Rose" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(closed).toBe(true));
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      name: "Notes",
      icon: "📓",
      accent: "rose",
      landingPageId: null,
    });
  });
});
