import { describe, expect, test } from "bun:test";
import { AppError, ForbiddenError, NotFoundError, UnprocessableError } from "@anbase/errors";
import {
  DATA_TRANSFER_LIMITS,
  TRANSFER_ERROR_CODES,
  TRANSFER_FORMAT,
  TRANSFER_VERSION,
} from "@khizana/shared/host";
import { DATA_TRANSFER_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { APP, createTransferHarness } from "../testing/transfer-harness";

const file = (items: unknown[]) => ({ format: TRANSFER_FORMAT, version: TRANSFER_VERSION, items });
const ITEMS = [
  { id: "a", title: "First" },
  { id: "b", title: "Second" },
];

async function rejection(work: Promise<unknown>): Promise<AppError> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

describe("transfer use cases", () => {
  test("an import counts what it did and leaves one audit row with counts, not content", async () => {
    const h = createTransferHarness();
    const result = await h.useCases.importData(h.ctx(), APP, "items", file(ITEMS));
    expect(result).toEqual({ created: 2, updated: 0, unchanged: 0, replayed: false });
    const [event] = h.audit.events;
    expect(event?.action).toBe(DATA_TRANSFER_AUDIT_ACTIONS.imported);
    expect(JSON.stringify(event)).not.toContain("First");
  });

  test("the same content again answers from the first run and runs nothing", async () => {
    const h = createTransferHarness();
    await h.useCases.importData(h.ctx(), APP, "items", file(ITEMS));
    const again = await h.useCases.importData(
      h.ctx(),
      APP,
      "items",
      file(ITEMS.map((item) => ({ title: item.title, id: item.id }))),
    );
    expect(again).toEqual({ created: 2, updated: 0, unchanged: 0, replayed: true });
    expect(h.invocations).toEqual(["import_items"]);
    expect(h.audit.events).toHaveLength(1);
  });

  test("changed content runs again and reports what changed", async () => {
    const h = createTransferHarness();
    await h.useCases.importData(h.ctx(), APP, "items", file(ITEMS));
    const result = await h.useCases.importData(
      h.ctx(),
      APP,
      "items",
      file([{ id: "a", title: "Edited" }, ITEMS[1]]),
    );
    expect(result).toEqual({ created: 0, updated: 1, unchanged: 1, replayed: false });
  });

  test("one bad item refuses the whole file before anything is written", async () => {
    const h = createTransferHarness();
    const error = await rejection(
      h.useCases.importData(h.ctx(), APP, "items", file([ITEMS[0], { id: "b" }, { title: "x" }])),
    );
    expect(error).toBeInstanceOf(UnprocessableError);
    expect(error.code).toBe(TRANSFER_ERROR_CODES.invalidItems);
    if (error instanceof UnprocessableError) {
      expect(error.issues.map((issue) => issue.path)).toContain("items.1.title");
    }
    expect(h.stored.size).toBe(0);
    expect(h.invocations).toEqual([]);
  });

  test("a file in another format or version, or too big, is refused", async () => {
    const h = createTransferHarness();
    for (const bad of [
      { format: "other", version: 1, items: [] },
      { format: TRANSFER_FORMAT, version: 2, items: [] },
      "text",
      null,
      { format: TRANSFER_FORMAT, version: 1 },
    ]) {
      expect((await rejection(h.useCases.importData(h.ctx(), APP, "items", bad))).code).toBe(
        TRANSFER_ERROR_CODES.badFormat,
      );
    }
    const many = Array.from({ length: DATA_TRANSFER_LIMITS.maxItems + 1 }, (_, i) => ({
      id: `i${i}`,
      title: "t",
    }));
    expect((await rejection(h.useCases.importData(h.ctx(), APP, "items", file(many)))).code).toBe(
      TRANSFER_ERROR_CODES.tooLarge,
    );
    const heavy = [{ id: "a", title: "x".repeat(DATA_TRANSFER_LIMITS.maxBytes) }];
    expect((await rejection(h.useCases.importData(h.ctx(), APP, "items", file(heavy)))).code).toBe(
      TRANSFER_ERROR_CODES.tooLarge,
    );
    expect(h.invocations).toEqual([]);
  });

  test("deeply nested items are refused without exhausting the stack", async () => {
    const h = createTransferHarness();
    let nested: unknown = "x";
    for (let level = 0; level < 5_000; level += 1) nested = [nested];
    expect(
      (await rejection(h.useCases.importData(h.ctx(), APP, "items", file([nested])))).code,
    ).toBe(TRANSFER_ERROR_CODES.tooLarge);
    expect(h.invocations).toEqual([]);
  });

  test("an app answer without counts is reported as the app's fault and leaves no run behind", async () => {
    const h = createTransferHarness();
    h.failImportWith({ created: "many" });
    expect((await rejection(h.useCases.importData(h.ctx(), APP, "items", file(ITEMS)))).code).toBe(
      TRANSFER_ERROR_CODES.badResult,
    );
    h.failImportWith(undefined);
    const retry = await h.useCases.importData(h.ctx(), APP, "items", file(ITEMS));
    expect(retry.replayed).toBe(false);
  });

  test("a viewer cannot import, even content that was imported before", async () => {
    const h = createTransferHarness();
    await h.useCases.importData(h.ctx(), APP, "items", file(ITEMS));
    h.setRole("viewer");
    expect(
      await rejection(h.useCases.importData(h.ctx(), APP, "items", file(ITEMS))),
    ).toBeInstanceOf(ForbiddenError);
  });

  test("an unknown app, importer or exporter is not found", async () => {
    const h = createTransferHarness();
    expect(
      await rejection(h.useCases.importData(h.ctx(), "gone", "items", file([]))),
    ).toBeInstanceOf(NotFoundError);
    expect(await rejection(h.useCases.importData(h.ctx(), APP, "nope", file([])))).toBeInstanceOf(
      NotFoundError,
    );
    expect(await rejection(h.useCases.exportData(h.ctx(), APP, "nope"))).toBeInstanceOf(
      NotFoundError,
    );
  });

  test("an export carries the envelope and audits the count", async () => {
    const h = createTransferHarness();
    await h.useCases.importData(h.ctx(), APP, "items", file(ITEMS));
    const out = await h.useCases.exportData(h.ctx(), APP, "items");
    expect(out).toMatchObject({
      format: TRANSFER_FORMAT,
      version: TRANSFER_VERSION,
      app: APP,
      transfer: "items",
      exportedAt: "2026-11-08T10:00:00.000Z",
    });
    expect(out.items).toEqual(ITEMS);
    expect(h.audit.events.at(-1)?.action).toBe(DATA_TRANSFER_AUDIT_ACTIONS.exported);
  });

  test("round trip: exporting then importing into a fresh app gives the same export", async () => {
    const source = createTransferHarness();
    await source.useCases.importData(source.ctx(), APP, "items", file(ITEMS));
    const exported = await source.useCases.exportData(source.ctx(), APP, "items");
    const target = createTransferHarness();
    await target.useCases.importData(target.ctx(), APP, "items", exported);
    expect((await target.useCases.exportData(target.ctx(), APP, "items")).items).toEqual(
      exported.items,
    );
  });
});
