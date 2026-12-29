import { describe, expect, test } from "bun:test";
import { HOST_CARDS } from "@khizana/shared/host";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { json, stubFetch } from "@/test/fetch-stub";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { HomeScreen } from "../home-screen";

const HOME = "/api/workspaces/w1/home-widgets";
const PAGE_ID = "11111111-1111-4111-8111-111111111111";

const gallery = {
  hostCards: HOST_CARDS,
  appWidgets: [
    {
      app: "fixture",
      appName: "Fixture",
      key: "probe_count",
      title: "Probes",
      shape: "stat",
      sizes: ["s"],
    },
  ],
  appTiles: [{ id: "fixture", name: "Fixture" }],
  spaces: [],
};

const greetingRow = {
  id: "w-greeting",
  kind: "host_card",
  app: "platform",
  key: "greeting",
  ref: null,
  size: "m",
  position: 0,
  available: true,
  sizes: ["s", "m", "l"],
  title: null,
  shape: null,
  sensitive: false,
};

const searchHits = {
  data: [
    {
      ref: { app: "platform", kind: "page", id: PAGE_ID },
      uri: `khizana:platform/page/${PAGE_ID}`,
      card: { title: "Plan" },
      snippet: "",
      updatedAt: "2026-11-09T09:00:00.000Z",
    },
    {
      ref: { app: "fixture", kind: "probe", id: "p1" },
      uri: "khizana:fixture/probe/p1",
      card: { title: "Not a page" },
      snippet: "",
      updatedAt: "2026-11-09T09:00:00.000Z",
    },
  ],
  hasMore: false,
  nextCursor: null,
};

describe("widget gallery", () => {
  test("lists what can go on home; adding writes the answer to the layout", async () => {
    let rows: unknown[] = [];
    const calls = stubFetch((call) => {
      const path = new URL(call.url).pathname;
      if (path === `${HOME}/kinds`) return json(gallery);
      if (path === HOME && call.method === "POST") {
        rows = [greetingRow];
        return json({ data: rows });
      }
      if (path === HOME) return json({ data: rows });
      return json({ data: [], hasMore: false, nextCursor: null, items: [] });
    });
    visit("/team?add-widget=");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByRole("dialog", { name: "Add a widget" })).toBeDefined();
    expect(await screen.findByRole("button", { name: "Add Probes" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Add Fixture" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Add Greeting" }));
    expect(await screen.findByRole("button", { name: "Greeting is on home" })).toBeDefined();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      widgets: [{ source: { kind: "host_card", card: "greeting" } }],
    });
  });

  test("the page search lives in the URL and offers pages only", async () => {
    stubFetch((call) => {
      const path = new URL(call.url).pathname;
      if (path === `${HOME}/kinds`) return json(gallery);
      if (path.endsWith("/search")) return json(searchHits);
      if (path === HOME) return json({ data: [] });
      return json({ data: [], hasMore: false, nextCursor: null, items: [] });
    });
    visit("/team?add-widget=");
    renderWithProviders(<HomeScreen />);
    const field = await screen.findByRole("searchbox", { name: "Pages" });
    fireEvent.change(field, { target: { value: "plan" } });
    expect(window.location.search).toBe("?add-widget=plan");
    expect(await screen.findByRole("button", { name: "Add Plan" })).toBeDefined();
    await waitFor(() => expect(screen.queryByText("Not a page")).toBeNull());
  });
});
