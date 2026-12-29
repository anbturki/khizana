import { describe, expect, test } from "bun:test";
import { bindOperation, defineOperationSpec } from "@khizana/host-sdk";
import { createFixtureMiniApp, FIXTURE_DEFAULTS } from "@khizana/mini-app-fixture";
import { WIDGET_ERROR_CODES, WIDGET_LIMITS } from "@khizana/shared/host";
import { z } from "zod";
import {
  type AppFactory,
  errorShape,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const FIXTURE_APP_ID = FIXTURE_DEFAULTS.id;
const WIDGET_KEY = "probe_count";
const PROBE_COUNT = 7;

const countSpec = defineOperationSpec({
  id: "count_probes",
  title: "Count probes",
  description: "Counts probes.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ count: z.number().int() }),
  http: { method: "GET", path: "/probes/count" },
});

/** The fixture app with one stat widget fed by a read operation. */
const widgetApp: AppFactory = (infra) => {
  const app = createFixtureMiniApp()(infra);
  const count = bindOperation(countSpec, { handle: async () => ({ count: PROBE_COUNT }) });
  const widget = {
    key: WIDGET_KEY,
    title: "Probes",
    shape: "stat",
    sizes: ["s", "m"],
    operation: countSpec.id,
    field: "count",
  } as const;
  return {
    ...app,
    manifest: { ...app.manifest, widgets: [widget] },
    operations: [...app.operations, count],
  };
};

const layoutBody = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      key: z.string().nullable(),
      position: z.number(),
      available: z.boolean(),
      title: z.string().nullable(),
    }),
  ),
});

const home = (h: HostHarness, rest = "") => workspacePath(h.ws.a, `/home-widgets${rest}`);

async function layout(h: HostHarness, as: string) {
  const result = await h.call("GET", home(h), { as });
  expect(result.status).toBe(200);
  return layoutBody.parse(result.body).data;
}

async function add(h: HostHarness, as: string, widgets: readonly unknown[]) {
  return h.call("POST", home(h), { as, body: { widgets } });
}

describe("home widgets over HTTP", () => {
  test("a new member's home starts with the apps card; added widgets survive a reload and stay theirs", async () => {
    await withHost({ apps: [] }, async (h) => {
      const defaults = [["app_launcher", 0]];
      const keys = (rows: readonly { key: string | null; position: number }[]) =>
        rows.map((w) => [w.key, w.position]);
      expect(keys(await layout(h, h.users.editor))).toEqual(defaults);
      const added = await add(h, h.users.editor, [
        { source: { kind: "host_card", card: "greeting" } },
        { source: { kind: "host_card", card: "recent_activity" }, size: "l" },
      ]);
      expect(added.status).toBe(200);
      const saved = await layout(h, h.users.editor);
      expect(keys(saved)).toEqual([...defaults, ["greeting", 1], ["recent_activity", 2]]);
      expect(keys(await layout(h, h.users.owner))).toEqual(defaults);

      const first = saved[1];
      if (first === undefined) throw new Error("seed failed");
      const moved = await h.call("PATCH", home(h, `/${first.id}`), {
        as: h.users.editor,
        body: { position: 2 },
      });
      expect(layoutBody.parse(moved.body).data.map((w) => w.key)).toEqual([
        "app_launcher",
        "recent_activity",
        "greeting",
      ]);
      const resized = await h.call("PATCH", home(h, `/${first.id}`), {
        as: h.users.editor,
        body: { size: "s" },
      });
      expect(resized.status).toBe(200);
      const removed = await h.call("DELETE", home(h, `/${first.id}`), { as: h.users.editor });
      expect(layoutBody.parse(removed.body).data).toHaveLength(2);
      const reset = await h.call("DELETE", home(h), { as: h.users.editor });
      expect(keys(layoutBody.parse(reset.body).data)).toEqual(defaults);

      const actions = h.audit.events.map((event) => event.action);
      expect(actions).toEqual([
        "home.initialized",
        "home.widgets_added",
        "home.initialized",
        "home.widget_arranged",
        "home.widget_arranged",
        "home.widget_removed",
        "home.reset",
      ]);
    });
  });

  test("a widget of another workspace is not found, and so is another workspace's home", async () => {
    await withHost({ apps: [] }, async (h) => {
      await add(h, h.users.editor, [{ source: { kind: "host_card", card: "search" } }]);
      const [mine] = await layout(h, h.users.editor);
      if (mine === undefined) throw new Error("seed failed");
      const theirs = workspacePath(h.ws.b, `/home-widgets/${mine.id}`);
      const remove = await h.call("DELETE", theirs, { as: h.users.outsider });
      expect(remove.status).toBe(404);
      const list = await h.call("GET", home(h), { as: h.users.outsider });
      expect(list.status).toBe(404);
      const owner = await h.call("DELETE", home(h, `/${mine.id}`), { as: h.users.owner });
      expect(owner.status).toBe(404);
    });
  });

  test("an unknown source, a bad size or extra fields are refused before the use case", async () => {
    await withHost({ apps: [] }, async (h) => {
      const bad = [
        [{ source: { kind: "iframe", url: "https://example.test" } }],
        [{ source: { kind: "host_card", card: "greeting" }, size: "xl" }],
        [{ source: { kind: "host_card", card: "greeting", href: "/x" } }],
        [{ source: { kind: "page", pageId: "not-a-uuid" } }],
      ];
      for (const widgets of bad) {
        expect((await add(h, h.users.editor, widgets)).status).toBe(422);
      }
      expect(h.audit.events).toEqual([]);
    });
  });

  test("the largest valid add, every source at full length, fits under the body cap", async () => {
    await withHost({ apps: [] }, async (h) => {
      const app = "a".repeat(WIDGET_LIMITS.keyChars);
      const widgets = Array.from({ length: WIDGET_LIMITS.perBatch }, (_, index) => ({
        source: {
          kind: "app_widget",
          app,
          key: `${"k".repeat(WIDGET_LIMITS.keyChars - 2)}${index}`,
        },
        size: "m",
      }));
      const body = JSON.stringify({ widgets });
      expect(new TextEncoder().encode(body).byteLength).toBeLessThan(WIDGET_LIMITS.requestBytes);
      const result = await add(h, h.users.editor, widgets);
      expect(result.status).toBe(404);
    });
  });

  test("a request body over the cap is refused, declared or chunked", async () => {
    await withHost({ apps: [] }, async (h) => {
      const oversized = "{".repeat(WIDGET_LIMITS.requestBytes + 1);
      const declared = await h.fetch(
        home(h),
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "content-length": String(oversized.length),
          },
          body: oversized,
        },
        h.users.editor,
      );
      expect(declared.status).toBe(422);
      expect(await declared.json()).toMatchObject({ code: WIDGET_ERROR_CODES.tooLarge });

      const chunk = new TextEncoder().encode("{".repeat(4_096));
      let sent = 0;
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (sent * chunk.byteLength > WIDGET_LIMITS.requestBytes) {
            controller.close();
            return;
          }
          sent += 1;
          controller.enqueue(chunk);
        },
      });
      const chunked = await h.fetch(
        home(h),
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: stream,
          duplex: "half",
        } as RequestInit,
        h.users.editor,
      );
      expect(chunked.status).toBe(422);
      expect(await chunked.json()).toMatchObject({ code: WIDGET_ERROR_CODES.tooLarge });
    });
  });

  test("an app widget reads its data as the member, and is unavailable once the app is off", async () => {
    await withHost({ apps: [widgetApp] }, async (h) => {
      expect((await install(h, h.ws.a, FIXTURE_APP_ID)).status).toBe(201);
      const gallery = await h.call("GET", home(h, "/kinds"), { as: h.users.viewer });
      expect(gallery.body).toMatchObject({
        appWidgets: [{ app: FIXTURE_APP_ID, key: WIDGET_KEY, shape: "stat" }],
      });
      const added = await add(h, h.users.viewer, [
        { source: { kind: "app_widget", app: FIXTURE_APP_ID, key: WIDGET_KEY } },
      ]);
      const widget = layoutBody.parse(added.body).data.at(-1);
      if (widget === undefined) throw new Error("seed failed");
      expect(widget).toMatchObject({ available: true, title: "Probes" });

      const data = await h.call("GET", home(h, "/data"), { as: h.users.viewer });
      expect(data.body).toEqual({
        data: [
          {
            widgetId: widget.id,
            content: {
              type: "app",
              value: { shape: "stat", data: { value: PROBE_COUNT, caption: null } },
            },
          },
        ],
      });

      const disable = workspacePath(h.ws.a, `/installations/${FIXTURE_APP_ID}/disable`);
      expect((await h.call("POST", disable, { as: h.users.owner })).status).toBe(200);
      const after = (await layout(h, h.users.viewer)).at(-1);
      expect(after).toMatchObject({ available: false, title: null });
      const gone = await h.call("GET", home(h, "/data"), { as: h.users.viewer });
      expect(gone.body).toEqual({
        data: [{ widgetId: widget.id, content: { type: "unavailable" } }],
      });
    });
  });

  test("a page widget names a live page; a page in the trash shows unavailable", async () => {
    await withHost({ apps: [] }, async (h) => {
      const as = h.users.editor;
      const space = await h.call("POST", workspacePath(h.ws.a, "/spaces"), {
        as,
        body: { name: "Notes" },
      });
      const { rootPageId } = z.object({ rootPageId: z.string() }).parse(space.body);
      const page = await h.call("POST", workspacePath(h.ws.a, "/pages"), {
        as,
        body: { parentId: rootPageId, title: "Plan" },
      });
      const { id: pageId } = z.object({ id: z.string() }).parse(page.body);
      await add(h, as, [{ source: { kind: "page", pageId } }]);
      expect((await layout(h, as)).at(-1)).toMatchObject({ available: true, title: "Plan" });

      const live = await h.call("GET", home(h, "/data"), { as });
      expect(live.body).toMatchObject({ data: [{ content: { type: "page", excerpt: "" } }] });
      await h.call("POST", workspacePath(h.ws.a, `/pages/${pageId}/archive`), { as });
      expect((await layout(h, as)).at(-1)).toMatchObject({ available: false, title: null });

      const theirs = await add(h, h.users.outsider, [{ source: { kind: "page", pageId } }]);
      expect(errorShape(theirs).status).toBe(404);
    });
  });

  test("the content read names widgets to reveal by id, and nothing else", async () => {
    await withHost({ apps: [] }, async (h) => {
      const bad = await h.call("GET", home(h, "/data?reveal=not-an-id"), { as: h.users.editor });
      expect(bad.status).toBe(422);
      const fine = await h.call("GET", home(h, `/data?reveal=${crypto.randomUUID()}`), {
        as: h.users.editor,
      });
      expect(fine.body).toEqual({ data: [] });
    });
  });
});
