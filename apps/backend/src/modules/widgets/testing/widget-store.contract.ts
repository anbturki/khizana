import { describe, expect, test } from "bun:test";
import type { NewWidget, WidgetRepository } from "../application/widget-store";

export interface WidgetStoreHarness {
  readonly widgets: WidgetRepository;
  /** A fresh workspace id the adapter may write to. */
  workspace(): Promise<string>;
  /** A fresh member of the workspace. */
  member(workspaceId: string): Promise<string>;
}

export type WithWidgetStore = (
  work: (harness: WidgetStoreHarness) => Promise<void>,
) => Promise<void>;

const PAGE_ID = "33333333-3333-4333-8333-333333333333";

function widget(workspaceId: string, memberId: string, overrides: Partial<NewWidget> = {}) {
  const row: NewWidget = {
    id: crypto.randomUUID(),
    workspaceId,
    memberId,
    kind: "host_card",
    app: "platform",
    widgetKey: "greeting",
    ref: null,
    size: "m",
    position: 0,
    ...overrides,
  };
  return row;
}

export function describeWidgetStoreContract(name: string, withStore: WithWidgetStore) {
  describe(`${name} widget store contract`, () => {
    test("a layout reads back by position; another member or workspace sees none of it", async () => {
      await withStore(async ({ widgets, workspace, member }) => {
        const ws = await workspace();
        const other = await workspace();
        const me = await member(ws);
        const them = await member(ws);
        const second = widget(ws, me, { position: 1, size: "l" });
        const first = widget(ws, me, { kind: "page", widgetKey: null, ref: PAGE_ID });
        await widgets.lockLayout(ws, me);
        await widgets.insertWidgets([second, first]);

        const layout = await widgets.listLayout(ws, me);
        expect(layout.map((row) => row.id)).toEqual([first.id, second.id]);
        expect(layout[0]).toMatchObject({ kind: "page", ref: PAGE_ID, widgetKey: null });
        expect(layout[1]).toMatchObject({ size: "l" });
        expect(layout[1]?.createdAt).toBeInstanceOf(Date);
        expect(await widgets.listLayout(ws, them)).toEqual([]);
        expect(await widgets.listLayout(other, me)).toEqual([]);
      });
    });

    test("size, place and delete touch only the member's own rows", async () => {
      await withStore(async ({ widgets, workspace, member }) => {
        const ws = await workspace();
        const me = await member(ws);
        const them = await member(ws);
        const mine = widget(ws, me);
        const theirs = widget(ws, them);
        await widgets.insertWidgets([mine, theirs]);

        await widgets.setSize(ws, me, theirs.id, "s");
        await widgets.place(ws, me, [{ id: theirs.id, position: 7 }]);
        await widgets.deleteWidgets(ws, me, [theirs.id]);
        expect(await widgets.listLayout(ws, them)).toMatchObject([{ size: "m", position: 0 }]);

        await widgets.setSize(ws, me, mine.id, "s");
        await widgets.place(ws, me, [{ id: mine.id, position: 3 }]);
        expect(await widgets.listLayout(ws, me)).toMatchObject([{ size: "s", position: 3 }]);
        await widgets.deleteWidgets(ws, me, [mine.id]);
        expect(await widgets.listLayout(ws, me)).toEqual([]);
      });
    });

    test("place renumbers many rows at once and leaves the rest alone", async () => {
      await withStore(async ({ widgets, workspace, member }) => {
        const ws = await workspace();
        const me = await member(ws);
        const rows = [0, 1, 2].map((position) => widget(ws, me, { position }));
        await widgets.insertWidgets(rows);
        const [a, b, c] = rows;
        if (a === undefined || b === undefined || c === undefined) throw new Error("seed failed");
        await widgets.place(ws, me, [
          { id: c.id, position: 0 },
          { id: a.id, position: 2 },
        ]);
        const layout = await widgets.listLayout(ws, me);
        expect(layout.map((row) => [row.id, row.position])).toEqual([
          [c.id, 0],
          [b.id, 1],
          [a.id, 2],
        ]);
      });
    });

    test("a home is marked once, for that member in that workspace only", async () => {
      await withStore(async ({ widgets, workspace, member }) => {
        const ws = await workspace();
        const other = await workspace();
        const me = await member(ws);
        const them = await member(ws);
        expect(await widgets.isInitialized(ws, me)).toBe(false);
        await widgets.markInitialized(ws, me, new Date());
        expect(await widgets.isInitialized(ws, me)).toBe(true);
        expect(await widgets.isInitialized(ws, them)).toBe(false);
        expect(await widgets.isInitialized(other, me)).toBe(false);
        await expect(widgets.markInitialized(ws, me, new Date())).rejects.toThrow();
      });
    });

    test("empty writes are no-ops", async () => {
      await withStore(async ({ widgets, workspace, member }) => {
        const ws = await workspace();
        const me = await member(ws);
        await widgets.insertWidgets([]);
        await widgets.place(ws, me, []);
        await widgets.deleteWidgets(ws, me, []);
        expect(await widgets.listLayout(ws, me)).toEqual([]);
      });
    });
  });
}
