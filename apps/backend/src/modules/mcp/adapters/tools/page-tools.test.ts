import { describe, expect, test } from "bun:test";
import { PAGE_ERROR_CODES } from "@khizana/shared/host";
import { z } from "zod";
import {
  createPageHarness,
  type PageHarness,
  USERS,
  WORKSPACE,
} from "../../../pages/testing/page-harness";
import { MINI_APP_SCOPE_ALL } from "../../../shared/call-context";
import type { McpTool, McpToolContext } from "../../core/tool";
import { createPageTools, PAGE_TOOL_NAMES } from "./page-tools";

// A module keeps its tools few; pages take 9, one for history, two for
// bounded search and reads, two for batch create and file import, two for canvas boards, and
// one to delete a space.
const PAGE_TOOL_BUDGET = 17;
const pageOutput = z.object({
  id: z.string(),
  docVersion: z.number(),
  blocks: z.array(z.object({ id: z.string(), markdown: z.string().nullable() })),
});
const noImports = { importPageFile: () => Promise.reject(new Error("not used here")) };

function toolContext(h: PageHarness, userId: string = USERS.editor): McpToolContext {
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
    role: "editor",
    apps: [],
  };
}

function setup() {
  const h = createPageHarness();
  const tools = createPageTools({ pages: h.pages, spaces: h.spaces, imports: noImports });
  const byName = (name: string): McpTool => {
    const tool = tools.find((candidate) => candidate.descriptor.name === name);
    if (tool === undefined) throw new Error(`no tool ${name}`);
    return tool;
  };
  const call = (name: string, args: unknown) => byName(name).invoke(toolContext(h), args);
  return { h, tools, byName, call };
}

describe("page tools surface", () => {
  test("exposes exactly the named tools, within the budget", () => {
    const { tools } = setup();
    expect(tools.map((tool) => tool.descriptor.name).sort()).toEqual(
      Object.values(PAGE_TOOL_NAMES).sort(),
    );
    expect(tools.length).toBeLessThanOrEqual(PAGE_TOOL_BUDGET);
  });

  test("reads are read-only; delete is destructive and asks for confirmation", () => {
    const { tools, byName } = setup();
    const reads = tools.filter((tool) => tool.descriptor.annotations.readOnly);
    expect(reads.map((tool) => tool.descriptor.name).sort()).toEqual(
      [
        PAGE_TOOL_NAMES.listSpaces,
        PAGE_TOOL_NAMES.searchPages,
        PAGE_TOOL_NAMES.readPage,
        PAGE_TOOL_NAMES.readBoard,
        PAGE_TOOL_NAMES.listPages,
        PAGE_TOOL_NAMES.getPage,
        PAGE_TOOL_NAMES.listVersions,
      ].sort(),
    );
    const remove = byName(PAGE_TOOL_NAMES.deletePage);
    expect(remove.descriptor.annotations.destructive).toBe(true);
    const pageId = "33333333-3333-4333-8333-333333333333";
    expect(remove.descriptor.input.safeParse({ pageId }).success).toBe(false);
    expect(remove.descriptor.input.safeParse({ pageId, confirm: true }).success).toBe(true);
  });
});

describe("page tools", () => {
  test("an agent creates a page, edits one block by id and reads it back as markdown", async () => {
    const { h, call } = setup();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const created = pageOutput.parse(
      (
        await call(PAGE_TOOL_NAMES.createPage, {
          parentId: space.rootPageId,
          title: "Plan",
          markdown: "first\n\nsecond",
          include: "blocks",
        })
      ).output,
    );
    const second = created.blocks[1]?.id ?? "";
    await call(PAGE_TOOL_NAMES.updatePage, {
      pageId: created.id,
      edits: [{ kind: "replace_block", blockId: second, markdown: "2nd" }],
    });
    const read = pageOutput.parse(
      (await call(PAGE_TOOL_NAMES.getPage, { pageId: created.id, include: "blocks" })).output,
    );
    expect(read.blocks.map((block) => block.markdown)).toEqual(["first", "2nd"]);
    expect(read.blocks[0]?.id).toBe(created.blocks[0]?.id);
    const writes = h.audit.events.filter((event) => event.source === "mcp");
    expect(writes.map((event) => event.action)).toEqual(["page.created", "page.updated"]);
  });

  test("replace_all is refused while the page holds a block markdown cannot carry", async () => {
    const { h, call } = setup();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    await h.pages.updatePage(h.ctx(), space.rootPageId, {
      doc: { type: "doc", content: [{ type: "formField", attrs: { id: "f" } }] },
      docVersion: 1,
    });
    const replace = call(PAGE_TOOL_NAMES.updatePage, {
      pageId: space.rootPageId,
      edits: [{ kind: "replace_all", markdown: "flat" }],
    });
    await expect(replace).rejects.toMatchObject({ code: PAGE_ERROR_CODES.markdownWouldLose });
  });

  test("delete moves to the trash and restore brings it back, or restores a version", async () => {
    const { h, call } = setup();
    const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const page = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId });
    const deleted = await call(PAGE_TOOL_NAMES.deletePage, { pageId: page.id, confirm: true });
    expect(deleted.output).toMatchObject({ archivedAt: expect.any(String) });
    const restored = await call(PAGE_TOOL_NAMES.restorePage, { pageId: page.id });
    expect(restored.output).toMatchObject({ archivedAt: null });
    const versions = await call(PAGE_TOOL_NAMES.listVersions, { pageId: page.id });
    expect(versions.output).toMatchObject({ items: [{ version: 1 }] });
    const back = await call(PAGE_TOOL_NAMES.restorePage, { pageId: page.id, version: 1 });
    expect(back.output).toMatchObject({ docVersion: 2 });
  });
});
