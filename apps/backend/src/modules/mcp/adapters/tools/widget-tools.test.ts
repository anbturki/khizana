import { describe, expect, test } from "bun:test";
import { UnprocessableError } from "@anbase/errors";
import { formatRef, pageRef } from "@khizana/shared/host";
import { z } from "zod";
import { MINI_APP_SCOPE_ALL } from "../../../shared/call-context";
import {
  createWidgetHarness,
  GYM,
  GYM_APP,
  PAGE_ID,
  USERS,
  type WidgetHarness,
  type WidgetHarnessOptions,
  WORKSPACE,
} from "../../../widgets/testing/widget-harness";
import type { McpTool, McpToolContext } from "../../core/tool";
import { createWidgetTools, WIDGET_TOOL_NAMES } from "./widget-tools";

const layoutOutput = z.object({
  items: z.array(z.object({ id: z.string(), key: z.string().nullable(), size: z.string() })),
});

function toolContext(h: WidgetHarness, userId: string): McpToolContext {
  return {
    call: { ...h.ctx(userId), source: "mcp" },
    principal: {
      connectionId: "c1",
      connectionName: "Laptop",
      workspaceId: WORKSPACE,
      userId,
      scopes: new Set(["read", "write"]),
      miniAppScope: MINI_APP_SCOPE_ALL,
      rateKey: "k",
    },
    role: "viewer",
    apps: [],
  };
}

function setup(options: WidgetHarnessOptions = {}) {
  const h = createWidgetHarness(options);
  const tools = createWidgetTools({ widgets: h.widgets });
  const byName = (name: string): McpTool => {
    const tool = tools.find((candidate) => candidate.descriptor.name === name);
    if (tool === undefined) throw new Error(`no tool ${name}`);
    return tool;
  };
  const call = async (name: string, args: unknown, userId: string = USERS.viewer) =>
    (await byName(name).invoke(toolContext(h, userId), args)).output;
  return { h, tools, byName, call };
}

describe("widget tools surface", () => {
  test("exposes exactly the six named tools", () => {
    const { tools } = setup();
    expect(tools.map((tool) => tool.descriptor.name).sort()).toEqual(
      [
        "platform_add_home_widget",
        "platform_list_home_widgets",
        "platform_list_widget_kinds",
        "platform_move_home_widget",
        "platform_remove_home_widget",
        "platform_reset_home",
      ].sort(),
    );
    const names: readonly string[] = Object.values(WIDGET_TOOL_NAMES);
    expect([...names].sort()).toEqual(tools.map((tool) => tool.descriptor.name).sort());
  });

  test("every member may arrange their own home; only reset is destructive and asks first", () => {
    const { tools, byName } = setup();
    expect(tools.every((tool) => tool.minRole === "viewer")).toBe(true);
    const destructive = tools.filter((tool) => tool.descriptor.annotations.destructive);
    expect(destructive.map((tool) => tool.descriptor.name)).toEqual([WIDGET_TOOL_NAMES.reset]);
    const reset = byName(WIDGET_TOOL_NAMES.reset).descriptor.input;
    expect(reset.safeParse({}).success).toBe(false);
    expect(reset.safeParse({ confirm: true }).success).toBe(true);
  });
});

describe("widget tools", () => {
  test("an agent adds, moves and resizes in one change, and removes; each change is one audit row", async () => {
    const { h, call } = setup();
    await call(WIDGET_TOOL_NAMES.add, { source: { kind: "host_card", card: "greeting" } });
    const added = layoutOutput.parse(
      await call(WIDGET_TOOL_NAMES.add, {
        source: { kind: "app_widget", app: GYM, key: "sessions_this_week" },
        size: "s",
      }),
    );
    const stat = added.items[1];
    if (stat === undefined) throw new Error("seed failed");
    const moved = layoutOutput.parse(
      await call(WIDGET_TOOL_NAMES.move, { widgetId: stat.id, position: 0, size: "m" }),
    );
    expect(moved.items.map((item) => [item.key, item.size])).toEqual([
      ["sessions_this_week", "m"],
      ["greeting", "m"],
    ]);
    const removed = layoutOutput.parse(await call(WIDGET_TOOL_NAMES.remove, { widgetId: stat.id }));
    expect(removed.items).toHaveLength(1);
    expect(h.audit.events.map((event) => event.action)).toEqual([
      "home.widgets_added",
      "home.widgets_added",
      "home.widget_arranged",
      "home.widget_removed",
    ]);
    expect(h.audit.events.every((event) => event.source === "mcp")).toBe(true);
  });

  test("a move with neither position nor size is refused", async () => {
    const { call } = setup();
    const widgetId = "33333333-3333-4333-8333-333333333333";
    await expect(call(WIDGET_TOOL_NAMES.move, { widgetId })).rejects.toBeInstanceOf(
      UnprocessableError,
    );
  });

  test("a page widget comes back as a resource link; the kinds list the gallery", async () => {
    const { byName, h } = setup();
    const ctx = toolContext(h, USERS.viewer);
    const result = await byName(WIDGET_TOOL_NAMES.add).invoke(ctx, {
      source: { kind: "page", pageId: PAGE_ID },
    });
    expect(result.refs.map(formatRef)).toEqual([formatRef(pageRef(PAGE_ID))]);
    const kinds = await byName(WIDGET_TOOL_NAMES.listKinds).invoke(ctx, {});
    expect(kinds.output).toMatchObject({ appTiles: [{ id: GYM, name: "Gym" }] });
  });

  test("each listed widget says whether it is sensitive; no tool reads widget values", async () => {
    const { h, call, tools } = setup();
    h.sources.apps.set(GYM, { ...GYM_APP, sensitivity: "high" });
    await call(WIDGET_TOOL_NAMES.add, {
      source: { kind: "app_widget", app: GYM, key: "sessions_this_week" },
    });
    expect(await call(WIDGET_TOOL_NAMES.list, {})).toMatchObject({ items: [{ sensitive: true }] });
    const outputs = tools.map((tool) => JSON.stringify(tool.descriptor.name));
    expect(outputs.some((name) => name.includes("read"))).toBe(false);
  });

  test("a first list gives the member the apps card, as the home screen does", async () => {
    const { h, call } = setup({ firstVisit: true });
    const listed = layoutOutput.parse(await call(WIDGET_TOOL_NAMES.list, {}));
    expect(listed.items.map((item) => [item.key, item.size])).toEqual([["app_launcher", "l"]]);
    expect(h.audit.events.map((event) => [event.action, event.source])).toEqual([
      ["home.initialized", "mcp"],
    ]);
  });

  test("reset puts back the default home", async () => {
    const { call } = setup();
    await call(WIDGET_TOOL_NAMES.add, { source: { kind: "host_card", card: "search" } });
    const reset = layoutOutput.parse(await call(WIDGET_TOOL_NAMES.reset, { confirm: true }));
    expect(reset.items.map((item) => item.key)).toEqual(["app_launcher"]);
    const listed = layoutOutput.parse(await call(WIDGET_TOOL_NAMES.list, {}));
    expect(listed.items.map((item) => item.key)).toEqual(["app_launcher"]);
  });
});
