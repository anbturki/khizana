import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import { HOST_CARDS, WIDGET_ERROR_CODES, WIDGET_LIMITS } from "@khizana/shared/host";
import { HOME_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import {
  createWidgetHarness,
  GYM,
  GYM_APP,
  PAGE_ID,
  SPACE_ID,
  USERS,
  type WidgetHarness,
  WORKSPACE,
} from "../testing/widget-harness";
import type { AddWidgetInput } from "./widget-use-cases";
import type { WidgetView } from "./widget-views";

const greeting: AddWidgetInput = { source: { kind: "host_card", card: "greeting" } };
const search: AddWidgetInput = { source: { kind: "host_card", card: "search" } };
const gymStat: AddWidgetInput = {
  source: { kind: "app_widget", app: GYM, key: "sessions_this_week" },
};
const FOREIGN_ID = "99999999-9999-4999-8999-999999999999";

function actions(h: WidgetHarness): string[] {
  return h.audit.events.map((event) => event.action);
}

async function seedHome(h: WidgetHarness, count: number): Promise<void> {
  await h.store.insertWidgets(
    Array.from({ length: count }, (_, position) => ({
      id: crypto.randomUUID(),
      workspaceId: "ws-home",
      memberId: USERS.editor,
      kind: "page" as const,
      app: "platform",
      widgetKey: null,
      ref: crypto.randomUUID(),
      size: "m" as const,
      position,
    })),
  );
}

function keysOf(layout: readonly WidgetView[]) {
  return layout.map((w) => [w.kind, w.key, w.size, w.position]);
}

const DEFAULT_LAYOUT = [["host_card", "app_launcher", "l", 0]];

describe("a member's first visit", () => {
  test("puts the apps card first and full width, once, with one audit row", async () => {
    const h = createWidgetHarness({ firstVisit: true });
    expect(keysOf(await h.widgets.listHomeWidgets(h.ctx()))).toEqual(DEFAULT_LAYOUT);
    expect(keysOf(await h.widgets.listHomeWidgets(h.ctx()))).toEqual(DEFAULT_LAYOUT);
    expect(actions(h)).toEqual([HOME_AUDIT_ACTIONS.initialized]);
    expect(h.audit.events[0]?.summary).toEqual({});
    expect(h.store.locks).toEqual([`ws-home/${USERS.editor}`]);
    expect(keysOf(await h.widgets.listHomeWidgets(h.ctx(USERS.viewer)))).toEqual(DEFAULT_LAYOUT);
  });

  test("a home that already holds widgets is left as it is, with no audit row", async () => {
    const h = createWidgetHarness({ firstVisit: true });
    await seedHome(h, 2);
    const before = await h.store.listLayout(WORKSPACE, USERS.editor);
    const layout = await h.widgets.listHomeWidgets(h.ctx());
    expect(layout.map((w) => w.id)).toEqual(before.map((w) => w.id));
    expect(actions(h)).toEqual([]);
    expect(await h.store.isInitialized(WORKSPACE, USERS.editor)).toBe(true);
  });

  test("a home emptied by hand stays empty on the next read", async () => {
    const h = createWidgetHarness({ firstVisit: true });
    const [apps] = await h.widgets.listHomeWidgets(h.ctx());
    if (apps === undefined) throw new Error("seed failed");
    expect(await h.widgets.removeHomeWidget(h.ctx(), apps.id)).toEqual([]);
    expect(await h.widgets.listHomeWidgets(h.ctx())).toEqual([]);
  });

  test("a first change lands after the default", async () => {
    const h = createWidgetHarness({ firstVisit: true });
    const layout = await h.widgets.addHomeWidgets(h.ctx(), [greeting]);
    expect(keysOf(layout)).toEqual([...DEFAULT_LAYOUT, ["host_card", "greeting", "m", 1]]);
    expect(actions(h)).toEqual([HOME_AUDIT_ACTIONS.initialized, HOME_AUDIT_ACTIONS.widgetsAdded]);
  });

  test("reset puts back the default; a reset of the default records nothing", async () => {
    const h = createWidgetHarness();
    await h.widgets.addHomeWidgets(h.ctx(), [greeting, search]);
    expect(keysOf(await h.widgets.resetHome(h.ctx()))).toEqual(DEFAULT_LAYOUT);
    expect(h.audit.events.at(-1)?.summary).toEqual({ removed: 2 });
    const rows = h.audit.events.length;
    expect(keysOf(await h.widgets.resetHome(h.ctx()))).toEqual(DEFAULT_LAYOUT);
    expect(h.audit.events).toHaveLength(rows);
  });

  test("a reset before any read gives the default once", async () => {
    const h = createWidgetHarness({ firstVisit: true });
    expect(keysOf(await h.widgets.resetHome(h.ctx()))).toEqual(DEFAULT_LAYOUT);
    expect(actions(h)).toEqual([HOME_AUDIT_ACTIONS.initialized]);
  });
});

describe("a member's home", () => {
  test("past the first visit, an empty home stays empty", async () => {
    const h = createWidgetHarness();
    expect(await h.widgets.listHomeWidgets(h.ctx())).toEqual([]);
    expect(await h.widgets.listHomeWidgets(h.ctx(USERS.viewer))).toEqual([]);
  });

  test("adds widgets at the end in the order given, with one audit row", async () => {
    const h = createWidgetHarness();
    await h.widgets.addHomeWidgets(h.ctx(), [greeting]);
    const layout = await h.widgets.addHomeWidgets(h.ctx(), [search, gymStat]);
    expect(layout.map((w) => [w.key, w.position, w.size])).toEqual([
      ["greeting", 0, "m"],
      ["search", 1, "m"],
      ["sessions_this_week", 2, "m"],
    ]);
    expect(layout[2]).toMatchObject({
      kind: "app_widget",
      app: GYM,
      available: true,
      title: "Sessions this week",
      shape: "stat",
      sizes: ["s", "m"],
      sensitive: false,
    });
    expect(actions(h)).toEqual([HOME_AUDIT_ACTIONS.widgetsAdded, HOME_AUDIT_ACTIONS.widgetsAdded]);
    expect(h.audit.events[1]?.summary).toMatchObject({ kinds: ["host_card", "app_widget"] });
  });

  test("adds every host card at once, so a member can bring back the classic home", async () => {
    const h = createWidgetHarness();
    const cards = HOST_CARDS.map((card) => ({ source: { kind: "host_card" as const, card } }));
    const layout = await h.widgets.addHomeWidgets(h.ctx(), cards);
    expect(layout.map((w) => w.key)).toEqual([...HOST_CARDS]);
  });

  test("tiles and pages show their source's name", async () => {
    const h = createWidgetHarness();
    const layout = await h.widgets.addHomeWidgets(h.ctx(), [
      { source: { kind: "app_tile", app: GYM }, size: "s" },
      { source: { kind: "app_tile", spaceId: SPACE_ID } },
      { source: { kind: "page", pageId: PAGE_ID }, size: "l" },
    ]);
    expect(layout.map((w) => [w.kind, w.title, w.ref, w.size])).toEqual([
      ["app_tile", "Gym", null, "s"],
      ["app_tile", "Notes", SPACE_ID, "m"],
      ["page", "Plans", PAGE_ID, "l"],
    ]);
  });

  test("a size the app widget does not allow is refused before anything is written", async () => {
    const h = createWidgetHarness();
    const attempt = h.widgets.addHomeWidgets(h.ctx(), [{ ...gymStat, size: "l" }]);
    await expect(attempt).rejects.toMatchObject({ code: WIDGET_ERROR_CODES.sizeNotAllowed });
    expect(h.audit.events).toEqual([]);
  });

  test("the same source twice is refused, in one batch or across two", async () => {
    const h = createWidgetHarness();
    await expect(h.widgets.addHomeWidgets(h.ctx(), [greeting, greeting])).rejects.toBeInstanceOf(
      ConflictError,
    );
    await h.widgets.addHomeWidgets(h.ctx(), [greeting]);
    await expect(h.widgets.addHomeWidgets(h.ctx(), [greeting])).rejects.toMatchObject({
      code: WIDGET_ERROR_CODES.duplicate,
    });
    expect(await h.widgets.listHomeWidgets(h.ctx())).toHaveLength(1);
  });

  test("a home holds at most the member cap", async () => {
    const h = createWidgetHarness();
    await seedHome(h, WIDGET_LIMITS.perMember);
    await expect(h.widgets.addHomeWidgets(h.ctx(), [greeting])).rejects.toMatchObject({
      code: WIDGET_ERROR_CODES.limitReached,
    });
    expect(h.audit.events.map((event) => event.result)).toEqual(["failure"]);
  });

  test("an empty or oversized batch is refused", async () => {
    const h = createWidgetHarness();
    await expect(h.widgets.addHomeWidgets(h.ctx(), [])).rejects.toBeInstanceOf(UnprocessableError);
    const many = Array.from({ length: WIDGET_LIMITS.perBatch + 1 }, () => greeting);
    await expect(h.widgets.addHomeWidgets(h.ctx(), many)).rejects.toBeInstanceOf(
      UnprocessableError,
    );
  });

  test("a hidden app's widget or tile cannot be added; one already placed stays", async () => {
    const h = createWidgetHarness();
    const [placed] = await h.widgets.addHomeWidgets(h.ctx(), [gymStat]);
    h.sources.apps.set(GYM, { ...GYM_APP, shown: false });
    const tile = h.widgets.addHomeWidgets(h.ctx(), [{ source: { kind: "app_tile", app: GYM } }]);
    await expect(tile).rejects.toBeInstanceOf(NotFoundError);
    expect(await h.widgets.listHomeWidgets(h.ctx())).toMatchObject([
      { id: placed?.id, available: true },
    ]);
  });

  test("a source the member cannot open is not found, and nothing is recorded", async () => {
    const h = createWidgetHarness();
    const attempts: AddWidgetInput[] = [
      { source: { kind: "page", pageId: FOREIGN_ID } },
      { source: { kind: "app_tile", spaceId: FOREIGN_ID } },
      { source: { kind: "app_tile", app: "finance" } },
      { source: { kind: "app_widget", app: GYM, key: "no_such_widget" } },
    ];
    for (const input of attempts) {
      await expect(h.widgets.addHomeWidgets(h.ctx(), [input])).rejects.toBeInstanceOf(
        NotFoundError,
      );
    }
    expect(h.audit.events).toEqual([]);
  });

  test("moves a widget, clamped to the ends; a move to its own place records nothing", async () => {
    const h = createWidgetHarness();
    const layout = await h.widgets.addHomeWidgets(h.ctx(), [greeting, search, gymStat]);
    const [first, , third] = layout;
    if (first === undefined || third === undefined) throw new Error("seed failed");
    const moved = await h.widgets.arrangeHomeWidget(h.ctx(), third.id, { position: 0 });
    expect(moved.map((w) => w.key)).toEqual(["sessions_this_week", "greeting", "search"]);
    expect(moved.map((w) => w.position)).toEqual([0, 1, 2]);
    const end = await h.widgets.arrangeHomeWidget(h.ctx(), first.id, { position: 99 });
    expect(end.map((w) => w.key)).toEqual(["sessions_this_week", "search", "greeting"]);
    const rows = h.audit.events.length;
    await h.widgets.arrangeHomeWidget(h.ctx(), first.id, { position: 2 });
    expect(h.audit.events).toHaveLength(rows);
  });

  test("resizes within the sizes the source allows", async () => {
    const h = createWidgetHarness();
    const [card, stat] = await h.widgets.addHomeWidgets(h.ctx(), [greeting, gymStat]);
    if (card === undefined || stat === undefined) throw new Error("seed failed");
    const resized = await h.widgets.arrangeHomeWidget(h.ctx(), card.id, { size: "l" });
    expect(resized[0]?.size).toBe("l");
    const refused = h.widgets.arrangeHomeWidget(h.ctx(), stat.id, { size: "l", position: 0 });
    await expect(refused).rejects.toMatchObject({ code: WIDGET_ERROR_CODES.sizeNotAllowed });
    expect((await h.widgets.listHomeWidgets(h.ctx())).map((w) => w.key)).toEqual([
      "greeting",
      "sessions_this_week",
    ]);
    const rows = h.audit.events.length;
    await h.widgets.arrangeHomeWidget(h.ctx(), card.id, { size: "l" });
    expect(h.audit.events).toHaveLength(rows);
  });

  test("a move and a resize together are one change with one audit row", async () => {
    const h = createWidgetHarness();
    const [, stat] = await h.widgets.addHomeWidgets(h.ctx(), [greeting, gymStat]);
    if (stat === undefined) throw new Error("seed failed");
    const rows = h.audit.events.length;
    const locks = h.store.locks.length;
    const layout = await h.widgets.arrangeHomeWidget(h.ctx(), stat.id, { position: 0, size: "s" });
    expect(layout.map((w) => [w.key, w.size])).toEqual([
      ["sessions_this_week", "s"],
      ["greeting", "m"],
    ]);
    expect(h.audit.events.slice(rows).map((event) => event.action)).toEqual([
      HOME_AUDIT_ACTIONS.widgetArranged,
    ]);
    expect(h.store.locks.length - locks).toBe(1);
    const empty = h.widgets.arrangeHomeWidget(h.ctx(), stat.id, {});
    await expect(empty).rejects.toBeInstanceOf(UnprocessableError);
  });

  test("removes a widget and closes the gap", async () => {
    const h = createWidgetHarness();
    const layout = await h.widgets.addHomeWidgets(h.ctx(), [greeting, search, gymStat]);
    const middle = layout[1];
    if (middle === undefined) throw new Error("seed failed");
    const after = await h.widgets.removeHomeWidget(h.ctx(), middle.id);
    expect(after.map((w) => [w.key, w.position])).toEqual([
      ["greeting", 0],
      ["sessions_this_week", 1],
    ]);
    expect(actions(h).at(-1)).toEqual(HOME_AUDIT_ACTIONS.widgetRemoved);
  });

  test("every change locks the member's layout before reading it", async () => {
    const h = createWidgetHarness();
    const [card] = await h.widgets.addHomeWidgets(h.ctx(), [greeting]);
    if (card === undefined) throw new Error("seed failed");
    await h.widgets.arrangeHomeWidget(h.ctx(), card.id, { position: 0 });
    await h.widgets.arrangeHomeWidget(h.ctx(), card.id, { size: "s" });
    await h.widgets.removeHomeWidget(h.ctx(), card.id);
    await h.widgets.resetHome(h.ctx());
    expect(h.store.locks).toEqual(Array(5).fill(`ws-home/${USERS.editor}`));
  });

  test("one member's changes never touch another member's home", async () => {
    const h = createWidgetHarness();
    const [mine] = await h.widgets.addHomeWidgets(h.ctx(), [greeting]);
    if (mine === undefined) throw new Error("seed failed");
    await h.widgets.addHomeWidgets(h.ctx(USERS.owner), [search]);
    const owner = h.ctx(USERS.owner);
    await expect(h.widgets.removeHomeWidget(owner, mine.id)).rejects.toBeInstanceOf(NotFoundError);
    const move = h.widgets.arrangeHomeWidget(owner, mine.id, { position: 0 });
    await expect(move).rejects.toBeInstanceOf(NotFoundError);
    await h.widgets.resetHome(owner);
    expect((await h.widgets.listHomeWidgets(h.ctx())).map((w) => w.key)).toEqual(["greeting"]);
  });

  test("a viewer arranges their own home", async () => {
    const h = createWidgetHarness();
    const viewer = h.ctx(USERS.viewer);
    const [card] = await h.widgets.addHomeWidgets(viewer, [greeting]);
    if (card === undefined) throw new Error("seed failed");
    await h.widgets.arrangeHomeWidget(viewer, card.id, { size: "s" });
    await h.widgets.removeHomeWidget(viewer, card.id);
    expect(await h.widgets.listHomeWidgets(viewer)).toEqual([]);
  });
});

describe("availability", () => {
  test("an uninstalled app, a trashed page and a gone space show unavailable, with no title", async () => {
    const h = createWidgetHarness();
    await h.widgets.addHomeWidgets(h.ctx(), [
      gymStat,
      { source: { kind: "app_tile", app: GYM } },
      { source: { kind: "page", pageId: PAGE_ID } },
      { source: { kind: "app_tile", spaceId: SPACE_ID } },
    ]);
    h.sources.apps.delete(GYM);
    h.sources.pages.delete(PAGE_ID);
    h.sources.spaces.delete(SPACE_ID);
    const layout = await h.widgets.listHomeWidgets(h.ctx());
    expect(layout.map((w) => [w.available, w.title])).toEqual([
      [false, null],
      [false, null],
      [false, null],
      [false, null],
    ]);
    const [stat] = layout;
    if (stat === undefined) throw new Error("seed failed");
    expect(await h.widgets.removeHomeWidget(h.ctx(), stat.id)).toHaveLength(3);
  });

  test("an app widget of a high-sensitivity app is marked to hide its values", async () => {
    const h = createWidgetHarness();
    h.sources.apps.set(GYM, { ...GYM_APP, sensitivity: "high" });
    const [stat] = await h.widgets.addHomeWidgets(h.ctx(), [gymStat]);
    expect(stat?.sensitive).toBe(true);
  });

  test("a call narrowed to apps finds no home unless it names the platform", async () => {
    const h = createWidgetHarness();
    await h.widgets.addHomeWidgets(h.ctx(), [greeting, gymStat]);
    const gymOnly = { ...h.ctx(), miniAppScope: [GYM] };
    await expect(h.widgets.listHomeWidgets(gymOnly)).rejects.toBeInstanceOf(NotFoundError);
    await expect(h.widgets.resetHome(gymOnly)).rejects.toBeInstanceOf(NotFoundError);
    await expect(h.widgets.listWidgetKinds(gymOnly)).rejects.toBeInstanceOf(NotFoundError);

    const platformOnly = { ...h.ctx(), miniAppScope: ["platform"] };
    const layout = await h.widgets.listHomeWidgets(platformOnly);
    expect(layout.map((w) => w.available)).toEqual([true, false]);
    await expect(
      h.widgets.addHomeWidgets(platformOnly, [{ source: { kind: "app_tile", app: GYM } }]),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  test("the gallery offers host cards, shown apps' widgets and tiles, and live spaces", async () => {
    const h = createWidgetHarness();
    h.sources.apps.set("hidden", { ...GYM_APP, app: "hidden", name: "Hidden", shown: false });
    const gallery = await h.widgets.listWidgetKinds(h.ctx());
    expect(gallery.hostCards).toEqual(HOST_CARDS);
    expect(gallery.appWidgets.map((w) => [w.app, w.key])).toEqual([[GYM, "sessions_this_week"]]);
    expect(gallery.appTiles).toEqual([{ id: GYM, name: "Gym" }]);
    expect(gallery.spaces).toEqual([{ id: SPACE_ID, name: "Notes" }]);
  });
});
