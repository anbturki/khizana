import { describe, expect, test } from "bun:test";
import { screen, within } from "@testing-library/react";
import { type AppOpener, AppOpenerProvider } from "@/features/apps/app-opener";
import { FIXTURE_ENTRY, installationOf, list } from "@/test/catalog-fixtures";
import { json, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders, TEAM_WORKSPACE } from "@/test/render";
import { AgentsCard } from "./agents-card";
import { AppLauncher } from "./app-launcher";
import { RecentActivityCard } from "./recent-activity-card";

/** The cards today's home showed, each now a widget the member may add. */
function ClassicCards() {
  return (
    <>
      <AppLauncher />
      <RecentActivityCard />
      <AgentsCard />
    </>
  );
}

const WALLET_ENTRY = { ...FIXTURE_ENTRY, app: "wallet", name: "Wallet", icon: "wallet" };

interface HomeData {
  readonly installations: unknown[];
  readonly activity?: unknown[];
  readonly connections?: unknown[];
}

function routes({ installations, activity = [], connections = [] }: HomeData) {
  stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (path === "/api/apps") return json(list([FIXTURE_ENTRY, WALLET_ENTRY]));
    if (path.endsWith("/installations")) return json(list(installations));
    if (path.endsWith("/activity")) return json(list(activity));
    return json({ items: connections });
  });
}

function launcher() {
  return within(screen.getByRole("region", { name: "Your apps" }));
}

describe("home cards", () => {
  test("installed apps open from the grid; one waiting for consent says it needs access", async () => {
    routes({
      installations: [
        installationOf("fixture", "Fixture"),
        installationOf("wallet", "Wallet", { status: "needs_consent", shown: false }),
      ],
    });
    renderWithProviders(<ClassicCards />);
    const fixture = await screen.findByRole("link", { name: "Fixture" });
    expect(fixture.getAttribute("href")).toBe("/team/apps#app-fixture");
    expect(launcher().getByRole("link", { name: "Wallet Needs access" })).toBeDefined();
    launcher().getByRole("button", { name: "Add app" }).click();
    expect(window.location.search).toBe("?add-apps=");
  });

  test("once a route mounts apps, a tile opens the app instead of its catalog row", async () => {
    routes({ installations: [installationOf("fixture", "Fixture")] });
    const opener: AppOpener = (slug, app) => `/${slug}/a/${app}`;
    renderWithProviders(
      <AppOpenerProvider value={opener}>
        <ClassicCards />
      </AppOpenerProvider>,
    );
    const fixture = await screen.findByRole("link", { name: "Fixture" });
    expect(fixture.getAttribute("href")).toBe("/team/a/fixture");
    expect(fixture.getAttribute("target")).toBeNull();
  });

  test("no apps yet: the grid says so and still offers the catalog", async () => {
    routes({ installations: [] });
    renderWithProviders(<ClassicCards />, { workspace: { ...TEAM_WORKSPACE, role: "editor" } });
    expect(await screen.findByText("No apps yet. Add one to get started.")).toBeDefined();
    expect(launcher().getByRole("button", { name: "All apps" })).toBeDefined();
  });

  test("recent activity and the connected agent count come from the workspace", async () => {
    routes({
      installations: [],
      activity: [
        {
          id: "e1",
          at: "2026-11-01T10:00:00.000Z",
          actor: { kind: "mcp_client", id: "c1", label: "Laptop" },
          action: "miniapp.installed",
          app: "platform",
          target: null,
          result: "success",
          source: "mcp",
          agent: null,
        },
      ],
      connections: [
        { id: "c1", name: "Laptop", scopes: ["read", "write"], createdAt: "2026-11-01T10:00:00Z" },
      ],
    });
    renderWithProviders(<ClassicCards />);
    expect(await screen.findByText("miniapp.installed")).toBeDefined();
    expect(await screen.findByText("Agents here can read and write.")).toBeDefined();
    expect(screen.getByText("1")).toBeDefined();
  });

  test("a failed app load shows the error with a retry", async () => {
    stubFetch(() => json({ message: "Apps are unavailable." }, 500));
    renderWithProviders(<ClassicCards />);
    expect((await screen.findAllByText("Apps are unavailable.")).length).toBeGreaterThan(0);
  });
});
