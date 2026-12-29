import { describe, expect, test } from "bun:test";
import { HOST_CARDS } from "@khizana/shared/host";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FIXTURE_ENTRY } from "@/test/catalog-fixtures";
import { json, type StubbedCall, stubFetch } from "@/test/fetch-stub";
import { visit } from "@/test/navigation-mock";
import { renderWithProviders } from "@/test/render";
import { HomeScreen } from "./home-screen";

const PAGE_ID = "11111111-1111-4111-8111-111111111111";
const HOME = "/api/workspaces/w1/home-widgets";
const CONTENT = `${HOME}/data`;
const APP_STALE_TIME_MS = 30_000;

interface WidgetRow {
  readonly id: string;
  readonly kind: string;
  readonly app: string;
  readonly key: string | null;
  readonly ref: string | null;
  readonly size: string;
  readonly position: number;
  readonly available: boolean;
  readonly sizes: string[];
  readonly title: string | null;
  readonly shape: string | null;
  readonly sensitive: boolean;
}

function widget(overrides: Partial<WidgetRow> & Pick<WidgetRow, "id">): WidgetRow {
  return {
    kind: "app_widget",
    app: "fixture",
    key: "probe_count",
    ref: null,
    size: "m",
    position: 0,
    available: true,
    sizes: ["s", "m"],
    title: "Probes",
    shape: "stat",
    sensitive: false,
    ...overrides,
  };
}

function cardRow(card: string, position: number): WidgetRow {
  return widget({
    id: `card-${card}`,
    kind: "host_card",
    app: "platform",
    key: card,
    position,
    sizes: ["s", "m", "l"],
    title: null,
    shape: null,
  });
}

function stat(widgetId: string, value: number, caption: string | null = null) {
  return { widgetId, content: { type: "app", value: { shape: "stat", data: { value, caption } } } };
}

type Extra = (call: StubbedCall, path: string) => Response | null | Promise<Response | null>;
const never = () => new Promise<Response>(() => {});

/** Serves `layout`; once `frozen` is set, later layout reads never answer. */
function serve(layout: { rows: WidgetRow[]; frozen?: boolean }, extra: Extra = () => null) {
  return stubFetch(async (call) => {
    const path = new URL(call.url).pathname;
    const answered = await extra(call, path);
    if (answered !== null) return answered;
    if (path === HOME && call.method === "GET") {
      return layout.frozen ? never() : json({ data: layout.rows });
    }
    if (path === CONTENT) return json({ data: [] });
    if (path === "/api/apps") return json({ data: [FIXTURE_ENTRY] });
    return json({ data: [], hasMore: false, nextCursor: null, items: [] });
  });
}

describe("home screen", () => {
  test("a new member's home opens on the apps card, full width, with the Add app tile", async () => {
    serve({ rows: [{ ...cardRow("app_launcher", 0), size: "l" }] });
    visit("/team");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByRole("heading", { name: "Your apps" })).toBeDefined();
    expect(await screen.findByText("Add app")).toBeDefined();
    expect(screen.queryByText("Your home is empty")).toBeNull();
    const item = screen.getByRole("list", { name: "Your home" }).firstElementChild;
    expect(item?.className).toContain("md:col-span-4");
  });

  test("reset asks first and shows the default home the server answers with", async () => {
    const state = { rows: [cardRow("search", 0)] };
    const calls = serve(state, (call, path) => {
      if (path !== HOME || call.method !== "DELETE") return null;
      state.rows = [{ ...cardRow("app_launcher", 0), size: "l" }];
      return json({ data: state.rows });
    });
    visit("/team?reset-home");
    renderWithProviders(<HomeScreen />);
    const dialog = await screen.findByRole("alertdialog", { name: "Reset your home?" });
    expect(within(dialog).getByText(/back to how it started/)).toBeDefined();
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset home" }));
    expect(await screen.findByRole("heading", { name: "Your apps" })).toBeDefined();
    expect(calls.filter((call) => call.method === "DELETE")).toHaveLength(1);
  });

  test("a home emptied by hand shows Add widget and a one-time way back to the current cards", async () => {
    const classic = HOST_CARDS.map((card, position) => cardRow(card, position));
    const state = { rows: [] as WidgetRow[], frozen: false };
    const calls = serve(state, (call, path) => {
      if (path !== HOME || call.method !== "POST") return null;
      state.frozen = true;
      return json({ data: classic.slice(0, 1) });
    });
    visit("/team");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByText("Your home is empty")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Add the current cards" }));
    expect(await screen.findByRole("list", { name: "Your home" })).toBeDefined();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      widgets: HOST_CARDS.map((card) => ({ source: { kind: "host_card", card } })),
    });
  });

  test("Add widget opens the gallery in the URL", async () => {
    serve({ rows: [] });
    visit("/team");
    renderWithProviders(<HomeScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Add widget" }));
    expect(window.location.search).toBe("?add-widget=");
    expect(await screen.findByRole("dialog", { name: "Add a widget" })).toBeDefined();
  });

  test("customize moves and resizes through one call each; focus follows the moved widget", async () => {
    const rows = [widget({ id: "w-a", position: 0 }), cardRow("search", 1)];
    const moved = [
      { ...cardRow("search", 0) },
      { ...rows[0], id: "w-a", position: 1 } as WidgetRow,
    ];
    const state = { rows };
    const calls = serve(state, (call) => {
      if (call.method !== "PATCH") return null;
      state.rows = moved;
      return json({ data: moved });
    });
    visit("/team?customize");
    renderWithProviders(<HomeScreen />);
    const earlier = await screen.findByRole("button", { name: "Move Probes earlier" });
    expect(earlier.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Move Probes later" }));
    expect(await screen.findByText("Probes moved to position 2")).toBeDefined();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({ position: 1 });
    await waitFor(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toBe("Move Probes earlier"),
    );

    const probeSizes = within(screen.getByRole("radiogroup", { name: "Size of Probes" }));
    expect(probeSizes.getByRole("radio", { name: "Large" }).hasAttribute("disabled")).toBe(true);
    expect(probeSizes.getByRole("radio", { name: "Medium" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  test("removing a widget announces it and moves focus to the widget that took its place", async () => {
    const rows = [widget({ id: "w-a", position: 0 }), cardRow("search", 1)];
    const state = { rows };
    serve(state, (call) => {
      if (call.method !== "DELETE") return null;
      state.rows = [cardRow("search", 0)];
      return json({ data: state.rows });
    });
    visit("/team?customize");
    renderWithProviders(<HomeScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove Probes" }));
    expect(await screen.findByText("Probes removed")).toBeDefined();
    await waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe("Search"));
  });

  test("removing the last widget puts focus on Add widget", async () => {
    const state = { rows: [cardRow("search", 0)] };
    serve(state, (call) => {
      if (call.method !== "DELETE") return null;
      state.rows = [];
      return json({ data: [] });
    });
    visit("/team?customize");
    renderWithProviders(<HomeScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove Search" }));
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Add widget"));
  });

  test("an unavailable widget is named by its kind and offers to remove it", async () => {
    serve({ rows: [widget({ id: "w-gone", available: false, title: null, shape: null })] });
    visit("/team?customize");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByText("No longer available")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Move Unavailable app widget earlier" }),
    ).toBeDefined();
  });

  test("app widgets read their data in one call; a sensitive one is read only once asked", async () => {
    const calls = serve(
      {
        rows: [
          widget({ id: "w-open", position: 0 }),
          widget({ id: "w-secret", key: "secret", sensitive: true, position: 1, title: "Balance" }),
        ],
      },
      (call, path) => {
        if (path !== CONTENT) return null;
        const revealed = new URL(call.url).searchParams.get("reveal") === "w-secret";
        const secret = revealed
          ? stat("w-secret", 900, "balance")
          : { widgetId: "w-secret", content: { type: "hidden" } };
        return json({ data: [stat("w-open", 42, "this week"), secret] });
      },
    );
    visit("/team");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByText("this week")).toBeDefined();
    const contentCalls = () => calls.filter((call) => new URL(call.url).pathname === CONTENT);
    expect(contentCalls()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Show values" }));
    expect(await screen.findByText("balance")).toBeDefined();
    expect(new URL(contentCalls().at(-1)?.url ?? "http://x").searchParams.get("reveal")).toBe(
      "w-secret",
    );
  });

  test("a page widget shows its opening text and links to the page by id", async () => {
    serve(
      {
        rows: [
          widget({
            id: "w-page",
            kind: "page",
            app: "platform",
            key: null,
            ref: PAGE_ID,
            title: "Plan",
            shape: null,
            sizes: ["s", "m", "l"],
          }),
        ],
      },
      (_call, path) =>
        path === CONTENT
          ? json({
              data: [{ widgetId: "w-page", content: { type: "page", excerpt: "Monday: legs" } }],
            })
          : null,
    );
    visit("/team");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByText("Monday: legs")).toBeDefined();
    const open = screen.getByRole("link", { name: "Open page" });
    expect(open.getAttribute("href")).toBe(`/team/pages/${PAGE_ID}`);
  });

  test("a page that is gone shows the unavailable state", async () => {
    serve(
      {
        rows: [
          widget({
            id: "w-page",
            kind: "page",
            app: "platform",
            key: null,
            ref: PAGE_ID,
            title: "Plan",
            shape: null,
          }),
        ],
      },
      (_call, path) =>
        path === CONTENT
          ? json({ data: [{ widgetId: "w-page", content: { type: "unavailable" } }] })
          : null,
    );
    visit("/team");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByText("No longer available")).toBeDefined();
  });

  test("layout changes run one after another", async () => {
    const rows = [widget({ id: "w-a", position: 0 }), cardRow("search", 1)];
    let open = 0;
    let peak = 0;
    serve({ rows }, async (call) => {
      if (call.method !== "PATCH" && call.method !== "DELETE") return null;
      open += 1;
      peak = Math.max(peak, open);
      await new Promise((resolve) => setTimeout(resolve, 20));
      open -= 1;
      return json({ data: rows });
    });
    visit("/team?customize");
    renderWithProviders(<HomeScreen />);
    fireEvent.click(await screen.findByRole("button", { name: "Move Probes later" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Search" }));
    await waitFor(() => expect(open).toBe(0));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(peak).toBe(1);
  });

  test("revealed values of a sensitive app are dropped from the cache once unused", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    serve(
      { rows: [widget({ id: "w-secret", sensitive: true, title: "Balance" })] },
      (call, path) => {
        if (path !== CONTENT) return null;
        const revealed = new URL(call.url).searchParams.get("reveal") === "w-secret";
        const content = revealed ? stat("w-secret", 900).content : { type: "hidden" };
        return json({ data: [{ widgetId: "w-secret", content }] });
      },
    );
    visit("/team");
    renderWithProviders(<HomeScreen />, { queryClient });
    fireEvent.click(await screen.findByRole("button", { name: "Show values" }));
    await screen.findByText("900");
    const revealedQuery = queryClient
      .getQueryCache()
      .getAll()
      .find((query) => query.queryKey.includes("w-secret"));
    expect(revealedQuery?.gcTime).toBe(0);
  });

  test("a space tile whose space is gone shows the unavailable state", async () => {
    serve(
      {
        rows: [
          widget({
            id: "w-space",
            kind: "app_tile",
            app: "platform",
            key: null,
            ref: PAGE_ID,
            title: "Notes",
            shape: null,
          }),
        ],
      },
      (_call, path) => (path.endsWith("/spaces") ? json({ data: [] }) : null),
    );
    visit("/team");
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByText("No longer available")).toBeDefined();
  });

  test("the gallery is read fresh each time it opens", async () => {
    const calls = serve({ rows: [cardRow("search", 0)] }, (_call, path) =>
      path === `${HOME}/kinds`
        ? json({ hostCards: ["search"], appWidgets: [], appTiles: [], spaces: [] })
        : null,
    );
    // The app's client keeps reads fresh for a while; the gallery must not rely on that.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: APP_STALE_TIME_MS } },
    });
    visit("/team?add-widget=");
    const view = renderWithProviders(<HomeScreen />, { queryClient });
    await screen.findByRole("button", { name: "Search is on home" });
    view.unmount();
    renderWithProviders(<HomeScreen />, { queryClient });
    await screen.findByRole("button", { name: "Search is on home" });
    await waitFor(() => {
      const kindsReads = calls.filter((call) => new URL(call.url).pathname === `${HOME}/kinds`);
      expect(kindsReads).toHaveLength(2);
    });
  });
});
