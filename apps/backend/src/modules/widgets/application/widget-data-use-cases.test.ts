import { describe, expect, test } from "bun:test";
import { ForbiddenError } from "@anbase/errors";
import { WIDGET_LIMITS } from "@khizana/shared/host";
import {
  createWidgetHarness,
  GYM,
  GYM_APP,
  PAGE_ID,
  type WidgetHarness,
} from "../testing/widget-harness";
import type { DeclaredWidget } from "./widget-sources";

const OPERATION_KEY = `${GYM}/get_week`;

async function placeGymWidget(h: WidgetHarness, widget?: Partial<DeclaredWidget>) {
  const [declared] = GYM_APP.widgets;
  if (declared === undefined) throw new Error("fixture has no widget");
  h.sources.apps.set(GYM, { ...GYM_APP, widgets: [{ ...declared, ...widget }] });
  const [placed] = await h.widgets.addHomeWidgets(h.ctx(), [
    { source: { kind: "app_widget", app: GYM, key: declared.key } },
  ]);
  if (placed === undefined) throw new Error("seed failed");
  return placed.id;
}

async function contentOf(h: WidgetHarness, widgetId: string, ctx = h.ctx()) {
  const all = await h.data.readHomeContent(ctx);
  return all.find((entry) => entry.widgetId === widgetId)?.content;
}

describe("a home's content", () => {
  test("an app widget is read through its declared operation, as the member, from its field", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h);
    h.sources.outputs.set(OPERATION_KEY, { sessions: 3, other: "dropped" });
    expect(await contentOf(h, id)).toEqual({
      type: "app",
      value: { shape: "stat", data: { value: 3, caption: null } },
    });
    expect(h.sources.calls).toEqual([{ app: GYM, operation: "get_week", input: {} }]);
  });

  test("a field the output only inherits is not read", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h);
    h.sources.outputs.set(OPERATION_KEY, Object.create({ sessions: 5 }));
    expect(await contentOf(h, id)).toEqual({ type: "failed" });
  });

  test("a list is cut to the shape's bounds and loses fields the shape does not name", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h, { shape: "list", field: "plans" });
    const long = "x".repeat(WIDGET_LIMITS.textChars + 50);
    const plans = Array.from({ length: WIDGET_LIMITS.listItems + 5 }, () => ({
      title: long,
      secret: "kept out",
    }));
    h.sources.outputs.set(OPERATION_KEY, { plans });
    const content = await contentOf(h, id);
    if (content?.type !== "app" || content.value.shape !== "list") throw new Error("not a list");
    expect(content.value.data).toHaveLength(WIDGET_LIMITS.listItems);
    expect(content.value.data[0]).toEqual({
      title: long.slice(0, WIDGET_LIMITS.textChars),
      subtitle: null,
    });
  });

  test("output in another shape fails that widget only", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h);
    await h.widgets.addHomeWidgets(h.ctx(), [{ source: { kind: "page", pageId: PAGE_ID } }]);
    h.sources.excerpts.set(PAGE_ID, "Monday: legs");
    h.sources.outputs.set(OPERATION_KEY, { sessions: "three" });
    const all = await h.data.readHomeContent(h.ctx());
    expect(all.map((entry) => entry.content)).toEqual([
      { type: "failed" },
      { type: "page", excerpt: "Monday: legs" },
    ]);
    expect(all[0]?.widgetId).toBe(id);
  });

  test("an app the member can no longer reach is unavailable", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h);
    h.sources.apps.delete(GYM);
    expect(await contentOf(h, id)).toEqual({ type: "unavailable" });
    expect(h.sources.calls).toEqual([]);
  });

  test("access lost during the call is unavailable; a refusal while still reachable is a failure", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h);
    h.sources.failNext = () => {
      h.sources.apps.delete(GYM);
      return new ForbiddenError();
    };
    expect(await contentOf(h, id)).toEqual({ type: "unavailable" });

    const again = createWidgetHarness();
    const stillThere = await placeGymWidget(again);
    again.sources.failNext = () => new ForbiddenError();
    expect(await contentOf(again, stillThere)).toEqual({ type: "failed" });
  });

  test("a call narrowed away from the app reads it as unavailable", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h);
    h.sources.outputs.set(OPERATION_KEY, { sessions: 1 });
    expect(await contentOf(h, id, { ...h.ctx(), miniAppScope: ["platform"] })).toEqual({
      type: "unavailable",
    });
  });

  test("operations run at most the concurrency cap at once", async () => {
    const h = createWidgetHarness();
    const keys = Array.from({ length: WIDGET_LIMITS.dataConcurrency * 2 }, (_, i) => `w_${i}`);
    const [declared] = GYM_APP.widgets;
    if (declared === undefined) throw new Error("fixture has no widget");
    h.sources.apps.set(GYM, { ...GYM_APP, widgets: keys.map((key) => ({ ...declared, key })) });
    await h.widgets.addHomeWidgets(
      h.ctx(),
      keys.map((key) => ({ source: { kind: "app_widget", app: GYM, key } })),
    );
    h.sources.outputs.set(OPERATION_KEY, { sessions: 1 });
    await h.data.readHomeContent(h.ctx());
    expect(h.sources.peakConcurrency).toBe(WIDGET_LIMITS.dataConcurrency);
  });

  test("a sensitive app's widget is not read until the member reveals it", async () => {
    const h = createWidgetHarness();
    const id = await placeGymWidget(h);
    h.sources.apps.set(GYM, { ...(h.sources.apps.get(GYM) ?? GYM_APP), sensitivity: "high" });
    h.sources.outputs.set(OPERATION_KEY, { sessions: 7 });
    expect(await contentOf(h, id)).toEqual({ type: "hidden" });
    expect(h.sources.calls).toEqual([]);
    const revealed = await h.data.readHomeContent(h.ctx(), new Set([id]));
    expect(revealed[0]?.content).toMatchObject({ type: "app" });
  });

  test("a page widget gets its opening text; a page in the trash is unavailable", async () => {
    const h = createWidgetHarness();
    const [page] = await h.widgets.addHomeWidgets(h.ctx(), [
      { source: { kind: "page", pageId: PAGE_ID } },
    ]);
    if (page === undefined) throw new Error("seed failed");
    h.sources.excerpts.set(PAGE_ID, "Plan for the week");
    expect(await contentOf(h, page.id)).toEqual({ type: "page", excerpt: "Plan for the week" });
    h.sources.pages.delete(PAGE_ID);
    expect(await contentOf(h, page.id)).toEqual({ type: "unavailable" });
  });
});
