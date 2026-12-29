import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import type { CallContext } from "../../shared/call-context";
import {
  createWidgetHarness,
  OTHER_WORKSPACE,
  USERS,
  type WidgetHarness,
  WORKSPACE,
} from "../testing/widget-harness";

const MALFORMED_ID = "not-a-widget";

async function seed(h: WidgetHarness): Promise<string> {
  const [widget] = await h.widgets.addHomeWidgets(h.ctx(), [
    { source: { kind: "host_card", card: "greeting" } },
  ]);
  if (widget === undefined) throw new Error("seed failed");
  return widget.id;
}

type Attempt = (h: WidgetHarness, ctx: CallContext, id: string) => Promise<unknown>;

const BY_ID: Record<string, Attempt> = {
  arrangeHomeWidget: (h, ctx, id) => h.widgets.arrangeHomeWidget(ctx, id, { position: 0 }),
  removeHomeWidget: (h, ctx, id) => h.widgets.removeHomeWidget(ctx, id),
};

const WHOLE_HOME: Record<string, (h: WidgetHarness, ctx: CallContext) => Promise<unknown>> = {
  listHomeWidgets: (h, ctx) => h.widgets.listHomeWidgets(ctx),
  listWidgetKinds: (h, ctx) => h.widgets.listWidgetKinds(ctx),
  addHomeWidgets: (h, ctx) =>
    h.widgets.addHomeWidgets(ctx, [{ source: { kind: "host_card", card: "search" } }]),
  resetHome: (h, ctx) => h.widgets.resetHome(ctx),
  readHomeContent: (h, ctx) => h.data.readHomeContent(ctx),
};

describe("home tenancy contract", () => {
  test.each(
    Object.entries(BY_ID),
  )("%s: another workspace's widget is not found", async (_n, attempt) => {
    const h = createWidgetHarness();
    const id = await seed(h);
    const rows = h.audit.events.length;
    const outsider = h.ctx(USERS.outsider, OTHER_WORKSPACE);
    await expect(attempt(h, outsider, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(h.audit.events).toHaveLength(rows);
  });

  test.each(
    Object.entries(BY_ID),
  )("%s: a non-member naming the workspace is not found", async (_n, attempt) => {
    const h = createWidgetHarness();
    const id = await seed(h);
    await expect(attempt(h, h.ctx(USERS.outsider), id)).rejects.toBeInstanceOf(NotFoundError);
  });

  test.each(Object.entries(BY_ID))("%s: a malformed id is not found", async (_n, attempt) => {
    const h = createWidgetHarness();
    await seed(h);
    await expect(attempt(h, h.ctx(), MALFORMED_ID)).rejects.toBeInstanceOf(NotFoundError);
  });

  test.each(Object.entries(WHOLE_HOME))("%s: a non-member is not found", async (_n, attempt) => {
    const h = createWidgetHarness();
    await seed(h);
    const rows = h.audit.events.length;
    await expect(attempt(h, h.ctx(USERS.outsider))).rejects.toBeInstanceOf(NotFoundError);
    expect(h.audit.events).toHaveLength(rows);
  });

  test("a non-member's first read gives no home in that workspace", async () => {
    const h = createWidgetHarness({ firstVisit: true });
    const attempt = h.widgets.listHomeWidgets(h.ctx(USERS.outsider));
    await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    expect(await h.store.isInitialized(WORKSPACE, USERS.outsider)).toBe(false);
    expect(await h.store.listLayout(WORKSPACE, USERS.outsider)).toEqual([]);
    expect(h.audit.events).toEqual([]);
  });

  test("a first visit in one workspace leaves the member's home in another untouched", async () => {
    const h = createWidgetHarness({ firstVisit: true });
    await h.widgets.listHomeWidgets(h.ctx(USERS.outsider, OTHER_WORKSPACE));
    expect(await h.store.isInitialized(OTHER_WORKSPACE, USERS.outsider)).toBe(true);
    expect(await h.store.isInitialized(WORKSPACE, USERS.outsider)).toBe(false);
    expect(await h.store.isInitialized(WORKSPACE, USERS.editor)).toBe(false);
  });

  test("a member of another workspace sees only their own home there", async () => {
    const h = createWidgetHarness();
    await seed(h);
    expect(await h.widgets.listHomeWidgets(h.ctx(USERS.outsider, OTHER_WORKSPACE))).toEqual([]);
  });
});
