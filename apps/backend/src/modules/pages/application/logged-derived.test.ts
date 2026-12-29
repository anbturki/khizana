import { describe, expect, test } from "bun:test";
import { createLogger } from "@anbase/logger";
import type { PageDoc } from "@khizana/shared/host";
import { z } from "zod";
import { createPageHarness } from "../testing/page-harness";
import { DERIVED_FAILURE_MESSAGE, DERIVED_STEPS, withLoggedFailures } from "./logged-derived";
import type { PageDerivedData } from "./page-derived";

const SECRET_TEXT = "the body must never reach a log line";
const BODY: PageDoc = {
  type: "doc",
  content: [
    { type: "paragraph", attrs: { id: "b1" }, content: [{ type: "text", text: SECRET_TEXT }] },
  ],
};
const logLine = z.object({
  msg: z.string(),
  step: z.string(),
  pageIds: z.array(z.string()),
  workspaceId: z.string(),
  err: z.object({ message: z.string() }),
});

function failing(): PageDerivedData {
  const fail = async () => {
    throw new Error("search is down");
  };
  return { saved: fail, archived: fail, restored: fail };
}

function capturedLogger() {
  const lines: string[] = [];
  const logger = createLogger({
    name: "pages-test",
    destination: { write: (line: string) => lines.push(line) },
  });
  return { logger, lines };
}

describe("derived data failures", () => {
  test("a save that committed answers as stored when the derived step throws, and the failure is logged", async () => {
    const { logger, lines } = capturedLogger();
    const h = createPageHarness({ wrapDerived: () => withLoggedFailures(failing(), logger) });
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const saved = await h.pages.updatePage(h.ctx(), space.rootPageId, { doc: BODY, docVersion: 1 });
    expect(saved.docVersion).toBe(2);
    expect((await h.store.findPage("ws-pages", space.rootPageId))?.docVersion).toBe(2);

    const logged = lines.map((line) => logLine.parse(JSON.parse(line)));
    expect(logged.at(-1)).toMatchObject({
      msg: DERIVED_FAILURE_MESSAGE,
      step: DERIVED_STEPS.saved,
      pageIds: [space.rootPageId],
      workspaceId: "ws-pages",
      err: { message: "search is down" },
    });
    expect(lines.join("\n")).not.toContain(SECRET_TEXT);
  });

  test("archive and restore still answer when the derived step throws", async () => {
    const { logger, lines } = capturedLogger();
    const h = createPageHarness({ wrapDerived: () => withLoggedFailures(failing(), logger) });
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const page = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId });
    expect((await h.pages.archivePage(h.ctx(), page.id)).archivedAt).not.toBeNull();
    expect((await h.pages.restorePage(h.ctx(), page.id)).archivedAt).toBeNull();
    const steps = lines.map((line) => logLine.parse(JSON.parse(line)).step);
    expect(steps.slice(-2)).toEqual([DERIVED_STEPS.archived, DERIVED_STEPS.restored]);
  });
});
