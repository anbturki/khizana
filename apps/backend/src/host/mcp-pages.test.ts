import { describe, expect, test } from "bun:test";
import {
  CANVAS_CONTENT_VERSION,
  DEFAULT_PAGE_KIND,
  emptyPageDoc,
  formatRef,
  PAGE_ERROR_CODES,
  PAGE_KIND,
  PAGE_LIMITS,
  PAGE_READ_LIMITS,
  PLATFORM_APP,
  pageRef,
  STYLES_TARGET,
} from "@khizana/shared/host";
import { z } from "zod";
import { PAGE_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { FILE_TOOL_NAMES } from "../modules/mcp/adapters/tools/file-tools";
import { PAGE_TOOL_NAMES } from "../modules/mcp/adapters/tools/page-tools";
import { type McpHarness, withMcp } from "../modules/mcp/testing/mcp-harness";
import { callTool, structured } from "../modules/mcp/testing/wire-schemas";
import { createDrizzlePages } from "../modules/pages/adapters/drizzle-pages";
import { PAGE_KIND_ADAPTERS } from "../modules/pages/adapters/page-kinds";
import { CANVAS_EDIT_KINDS } from "../modules/pages/application/canvas-edit-schema";
import { PAGE_EDIT_KINDS } from "../modules/pages/application/page-markdown-use-cases";
import { workspacePath } from "./testing/host-harness";

const SECTIONS = ["Logistics", "Budget", "Packing", "Schedule", "Contacts", "Risks"] as const;
const PARAGRAPHS_PER_SECTION = 7;
const UNIQUE_WORD = "zeppelin";
const CELL_WORD = "carabiner";
const TABLE_PAGE = [
  "## Packing list",
  [
    "| Item           |    Who |",
    "| :------------- | -----: |",
    `| ${CELL_WORD} rope |    Sam |`,
    "| tent \\| pegs   | a<br>b |",
  ].join("\n"),
  ["|    |        |", "| -- | ------ |", "| no | header |"].join("\n"),
].join("\n\n");
const SPARE_PAGES = PAGE_READ_LIMITS.listPageSize + 1;
const OUTLINE_SIZE_FACTOR = 4;

const created = z.object({ id: z.string(), docVersion: z.number() });
const spaceOutput = z.object({ id: z.string(), rootPageId: z.string() });
const fileOutput = z.object({ id: z.string() });
const hitsOutput = z.object({
  hits: z.array(z.object({ pageId: z.string(), sectionId: z.string(), charCount: z.number() })),
});
const kindHits = z.object({
  hits: z.array(
    z.object({ pageId: z.string(), kind: z.string(), sectionId: z.string(), heading: z.string() }),
  ),
});
const readOutput = z.object({
  text: z.string(),
  offset: z.number(),
  nextOffset: z.number().nullable(),
});
const outlineOutput = z.object({
  outline: z.array(z.object({ sectionId: z.string() })),
  blocks: z.array(z.unknown()).optional(),
  totalChars: z.number(),
});
const treeOutput = z.object({
  items: z.array(z.object({ id: z.string(), depth: z.number(), hasChildren: z.boolean() })),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});
const batchOutput = z.object({
  items: z.array(
    z.object({ id: z.string(), title: z.string(), path: z.string(), outcome: z.string() }),
  ),
  created: z.number(),
  updated: z.number(),
});
const markdownWire = z.object({ markdown: z.string() });
const frame = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });
const canvasOutline = z.array(
  z.object({ sectionId: z.string(), charCount: z.number(), frame: frame.optional() }),
);
const canvasOutput = z.object({
  docVersion: z.number(),
  outline: canvasOutline,
  stylesChars: z.number().optional(),
  notes: z.array(z.unknown()).optional(),
  links: z.array(z.unknown()).optional(),
});
const boardOutput = z.object({
  title: z.string().nullable(),
  text: z.string(),
  offset: z.number(),
  totalChars: z.number(),
  truncated: z.boolean(),
  nextOffset: z.number().nullable(),
});
const editOutput = z.object({
  docVersion: z.number(),
  results: z.array(z.unknown()),
  outline: canvasOutline,
});
const httpHits = z.object({
  data: z.array(z.object({ pageId: z.string(), kind: z.string(), sectionId: z.string() })),
});

const SETUP_BODY = "Install it, then read [[Daily use]].";
const WIKI = [
  { path: "guides/setup.md", markdown: `# Setup guide\n\n${SETUP_BODY}` },
  { path: "guides/Daily-use.md", markdown: "Back to [[Setup guide]]; [[Nowhere]] is not a page." },
];
const NOTES_FILE = "# Imported notes\n\nKept in a file.";
const CANVAS_BOARDS = ["home", "pricing", "about", "blog", "contact"] as const;
const CANVAS_STYLES = "h1 { font: 600 32px/1.2 serif; } p { margin: 0 0 12px; }";
const BOARD_WORD = "quokka";
const FILLER = "<p>Every plan ships with support and a calm onboarding call.</p>";
const FILLER_REPEATS = 30;
const BOARD_READ_CHARS = 500;
const NEW_BOARD = { id: "signup", title: "Sign up", x: 0, y: 1000, w: 1440, h: 900 };

function boardTitle(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

function boardHtml(id: string): string {
  const lead =
    id === "pricing" ? `<h1>Plans for every ${BOARD_WORD}</h1>` : "<h1>Welcome home</h1>";
  return lead + FILLER.repeat(FILLER_REPEATS);
}

function canvasContent(ids: readonly string[]) {
  return {
    v: CANVAS_CONTENT_VERSION,
    styles: CANVAS_STYLES,
    boards: ids.map((id, index) => ({
      id,
      title: boardTitle(id),
      x: index * 1500,
      y: 0,
      w: 1440,
      h: 900,
      html: boardHtml(id),
    })),
  };
}

function paragraph(section: string, index: number): string {
  return (
    `Paragraph ${index} of ${section}: the group reviews notes, dates and costs before each ` +
    "stop, and writes down what changed since the last call so nobody repeats the work."
  );
}

function sectionMarkdown(section: string): string[] {
  const body = Array.from({ length: PARAGRAPHS_PER_SECTION }, (_, index) =>
    paragraph(section, index + 1),
  );
  if (section !== SECTIONS[0]) return [`## ${section}`, ...body];
  const route = `We take the ${UNIQUE_WORD} from the lake shore and land before noon.`;
  return [`## ${section}`, ...body, "### Air route", route, paragraph("Air route", 1)];
}

const LARGE_PAGE = [
  "A plan for the autumn trip, kept up to date by everyone going.",
  ...SECTIONS.flatMap(sectionMarkdown),
].join("\n\n");

async function call<S extends z.ZodType>(
  h: McpHarness,
  key: string,
  name: string,
  args: object,
  schema: S,
): Promise<z.output<S>> {
  const result = await callTool(h, key, name, args);
  expect(result.isError).toBe(false);
  return structured(result, schema);
}

async function seed(h: McpHarness) {
  const { key } = await h.connect(h.ws.a, h.users.editor);
  const space = await call(h, key, PAGE_TOOL_NAMES.createSpace, { name: "Trips" }, spaceOutput);
  const page = await call(
    h,
    key,
    PAGE_TOOL_NAMES.createPage,
    { parentId: space.rootPageId, title: "Autumn trip", markdown: LARGE_PAGE },
    created,
  );
  return { key, spaceId: space.id, rootPageId: space.rootPageId, pageId: page.id };
}

async function seedChildren(h: McpHarness, spaceId: string, parentId: string, count: number) {
  const store = createDrizzlePages(h.db, PAGE_KIND_ADAPTERS);
  for (let position = 0; position < count; position += 1) {
    await store.insertPage({
      id: crypto.randomUUID(),
      workspaceId: h.ws.a,
      spaceId,
      parentId,
      position,
      title: `Spare ${position}`,
      icon: null,
      kind: DEFAULT_PAGE_KIND,
      doc: emptyPageDoc(),
      createdBy: h.users.editor,
      createdAgent: null,
    });
  }
}

async function storedMarkdown(h: McpHarness, pageId: string): Promise<string> {
  const path = workspacePath(h.ws.a, `/pages/${pageId}/markdown`);
  const wire = await h.callMcpHost("GET", path, { as: h.users.editor });
  return markdownWire.parse(wire.body).markdown;
}

type ReadPart = z.output<typeof readOutput>;

async function readAll(h: McpHarness, key: string, args: object): Promise<ReadPart[]> {
  const parts: ReadPart[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const part: ReadPart = await call(
      h,
      key,
      PAGE_TOOL_NAMES.readPage,
      { ...args, offset },
      readOutput,
    );
    parts.push(part);
    offset = part.nextOffset;
  }
  return parts;
}

async function search(h: McpHarness, key: string, query: string) {
  return (await call(h, key, PAGE_TOOL_NAMES.searchPages, { query }, hitsOutput)).hits;
}

function auditRows(h: McpHarness, action: string) {
  return h.audit.events.filter((event) => event.action === action);
}

describe("pages over MCP", () => {
  test("search points at a section; reads come back bounded; replace_section keeps the rest", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { key, spaceId, pageId } = await seed(h);
      const [hit, ...rest] = await search(h, key, UNIQUE_WORD);
      expect(rest).toEqual([]);
      expect(hit).toMatchObject({ pageId, sectionId: "logistics/air-route" });

      const section = await readAll(h, key, { pageId, section: hit?.sectionId });
      const sectionText = section.map((part) => part.text).join("");
      expect(sectionText.startsWith("### Air route")).toBe(true);
      expect(sectionText.length).toBe(hit?.charCount ?? -1);

      const stored = await storedMarkdown(h, pageId);
      const parts = await readAll(h, key, { pageId });
      expect(parts.length).toBeGreaterThan(1);
      expect(parts.map((part) => part.text).join("")).toBe(stored);

      const outline = await callTool(h, key, PAGE_TOOL_NAMES.getPage, { pageId });
      const view = structured(outline, outlineOutput);
      expect(view.blocks).toBeUndefined();
      expect(view.outline.map((entry) => entry.sectionId)).toContain("logistics/air-route");
      expect(JSON.stringify(outline.structuredContent).length * OUTLINE_SIZE_FACTOR).toBeLessThan(
        stored.length,
      );
      const blocksArgs = { pageId, include: "blocks", offset: 100 };
      const blocks = await call(h, key, PAGE_TOOL_NAMES.getPage, blocksArgs, outlineOutput);
      expect(blocks.totalChars).toBe(stored.length);

      await seedChildren(h, spaceId, pageId, SPARE_PAGES);
      const first = await call(
        h,
        key,
        PAGE_TOOL_NAMES.listPages,
        { spaceId, depth: 2 },
        treeOutput,
      );
      expect(first.hasMore).toBe(true);
      const nextArgs = { spaceId, depth: 2, cursor: first.nextCursor };
      const next = await call(h, key, PAGE_TOOL_NAMES.listPages, nextArgs, treeOutput);
      expect(first.items.length + next.items.length).toBe(SPARE_PAGES + 1);

      const replacement = "## Budget\n\nOne shared kitty of four hundred euros.";
      const edits = [{ kind: "replace_section", section: "budget", markdown: replacement }];
      await call(h, key, PAGE_TOOL_NAMES.updatePage, { pageId, edits }, created);
      const start = stored.indexOf("## Budget");
      const end = stored.indexOf("## Packing");
      expect(await storedMarkdown(h, pageId)).toBe(
        `${stored.slice(0, start)}${replacement}\n\n${stored.slice(end)}`,
      );
      expect(await search(h, key, "kitty")).toMatchObject([{ pageId, sectionId: "budget" }]);
    });
  });

  test("a wiki tree is made once, links resolve, and repeats or re-imports duplicate nothing", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const space = await call(h, key, PAGE_TOOL_NAMES.createSpace, { name: "Wiki" }, spaceOutput);
      const parentId = space.rootPageId;
      const before = auditRows(h, PAGE_AUDIT_ACTIONS.created).length;

      const first = await callTool(h, key, PAGE_TOOL_NAMES.createPages, { parentId, items: WIKI });
      const made = structured(first, batchOutput);
      expect(made.items.map(({ title, path, outcome }) => ({ title, path, outcome }))).toEqual([
        { title: "guides", path: "guides", outcome: "created" },
        { title: "Setup guide", path: "guides/setup.md", outcome: "created" },
        { title: "Daily-use", path: "guides/Daily-use.md", outcome: "created" },
      ]);
      expect(JSON.stringify(first.structuredContent)).not.toContain(SETUP_BODY);
      expect(auditRows(h, PAGE_AUDIT_ACTIONS.created).length - before).toBe(3);

      const [, setupId = "", dailyId = ""] = made.items.map((item) => item.id);
      expect(await storedMarkdown(h, setupId)).toContain(`(${formatRef(pageRef(dailyId))})`);
      const dailyText = await storedMarkdown(h, dailyId);
      expect(dailyText).toContain(formatRef(pageRef(setupId)));
      expect(dailyText).toContain("; Nowhere is not a page.");

      const repeat = { parentId, items: WIKI, onConflict: "update" };
      const again = await call(h, key, PAGE_TOOL_NAMES.createPages, repeat, batchOutput);
      expect(again).toMatchObject({ created: 0, updated: 2 });
      expect(again.items.map((item) => item.id)).toEqual([setupId, dailyId]);
      const twice = [WIKI[0], { ...WIKI[0], path: "Guides/SETUP.md" }];
      const clash = await callTool(h, key, PAGE_TOOL_NAMES.createPages, {
        ...repeat,
        items: twice,
      });
      expect(clash.content[0]?.text).toMatch(/same page as another item/);

      const upload = {
        app: PLATFORM_APP,
        name: "notes.md",
        mimeType: "text/markdown",
        contentBase64: Buffer.from(NOTES_FILE).toString("base64"),
      };
      const importOnce = async () => {
        const file = await call(h, key, FILE_TOOL_NAMES.upload, upload, fileOutput);
        const args = { fileId: file.id, parentId, onConflict: "update" };
        return call(h, key, PAGE_TOOL_NAMES.importPageFiles, args, batchOutput);
      };
      const imported = await importOnce();
      expect(imported.items).toMatchObject([{ title: "Imported notes", outcome: "created" }]);
      expect(await importOnce()).toMatchObject({ created: 0, updated: 1 });
      expect(await storedMarkdown(h, imported.items[0]?.id ?? "")).toBe("Kept in a file.");
    });
  });

  test("a canvas reads outline first, a board at a time, and changes by batched edits", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { key, rootPageId } = await seed(h);
      const content = canvasContent(CANVAS_BOARDS);
      const args = { parentId: rootPageId, title: "Landing", kind: PAGE_KIND.canvas };
      const before = auditRows(h, PAGE_AUDIT_ACTIONS.created).length;
      const page = await call(h, key, PAGE_TOOL_NAMES.createPage, { ...args, content }, created);
      expect(auditRows(h, PAGE_AUDIT_ACTIONS.created).length).toBe(before + 1);

      const outlineRead = await callTool(h, key, PAGE_TOOL_NAMES.getPage, { pageId: page.id });
      const read = structured(outlineRead, canvasOutput);
      expect(read.outline.map((entry) => entry.sectionId)).toEqual([...CANVAS_BOARDS]);
      expect(read.outline[0]).toMatchObject({ charCount: boardHtml("home").length });
      expect(read.outline[0]?.frame).toEqual({ x: 0, y: 0, w: 1440, h: 900 });
      expect(read.stylesChars).toBe(CANVAS_STYLES.length);
      expect(outlineRead.structuredContent).not.toHaveProperty("content");
      const replySize = JSON.stringify(outlineRead.structuredContent).length;
      expect(replySize * OUTLINE_SIZE_FACTOR).toBeLessThan(JSON.stringify(content).length);

      const boardArgs = { pageId: page.id, board: "home", limit: BOARD_READ_CHARS };
      const first = await call(h, key, PAGE_TOOL_NAMES.readBoard, boardArgs, boardOutput);
      expect(first).toMatchObject({ offset: 0, truncated: true, nextOffset: BOARD_READ_CHARS });
      expect(first.totalChars).toBe(boardHtml("home").length);
      const rest = { ...boardArgs, offset: first.nextOffset, limit: first.totalChars };
      const second = await call(h, key, PAGE_TOOL_NAMES.readBoard, rest, boardOutput);
      expect(first.text + second.text).toBe(boardHtml("home"));
      const styles = { pageId: page.id, board: STYLES_TARGET };
      const sheet = await call(h, key, PAGE_TOOL_NAMES.readBoard, styles, boardOutput);
      expect(sheet).toMatchObject({ text: CANVAS_STYLES, title: null, nextOffset: null });

      const updatedBefore = auditRows(h, PAGE_AUDIT_ACTIONS.updated).length;
      const ops = [
        { kind: CANVAS_EDIT_KINDS.patch, board: "home", find: "Welcome home", replace: "Hi" },
        { kind: CANVAS_EDIT_KINDS.addBoard, board: { ...NEW_BOARD, html: "<p>Sign up</p>" } },
      ];
      const editArgs = { pageId: page.id, docVersion: page.docVersion, ops };
      const edited = await call(h, key, PAGE_TOOL_NAMES.editCanvas, editArgs, editOutput);
      expect(edited.docVersion).toBe(page.docVersion + 1);
      expect(edited.results).toEqual([
        { kind: CANVAS_EDIT_KINDS.patch, board: "home", replaced: 1 },
        { kind: CANVAS_EDIT_KINDS.addBoard, board: NEW_BOARD.id },
      ]);
      expect(edited.outline.map((entry) => entry.sectionId)).toEqual([
        ...CANVAS_BOARDS,
        NEW_BOARD.id,
      ]);
      expect(auditRows(h, PAGE_AUDIT_ACTIONS.updated).length).toBe(updatedBefore + 1);
      const home = await call(h, key, PAGE_TOOL_NAMES.readBoard, boardArgs, boardOutput);
      expect(home.text.startsWith("<h1>Hi</h1>")).toBe(true);

      const ambiguous = {
        pageId: page.id,
        ops: [
          { kind: CANVAS_EDIT_KINDS.patch, board: "home", find: "Hi", replace: "Hello" },
          { kind: CANVAS_EDIT_KINDS.patch, board: "home", find: FILLER, replace: "x" },
        ],
      };
      const refused = await callTool(h, key, PAGE_TOOL_NAMES.editCanvas, ambiguous);
      expect(refused.isError).toBe(true);
      expect(refused.content[0]?.text).toMatch(/find matches \d+ times in home/);
      expect(h.audit.events.at(-1)?.reason).toBe(PAGE_ERROR_CODES.findAmbiguous);
      const after = await call(h, key, PAGE_TOOL_NAMES.getPage, { pageId: page.id }, canvasOutput);
      expect(after.docVersion).toBe(edited.docVersion);
      expect(auditRows(h, PAGE_AUDIT_ACTIONS.updated).length).toBe(updatedBefore + 1);

      const asMarkdown = await callTool(h, key, PAGE_TOOL_NAMES.createPage, {
        ...args,
        markdown: "# Welcome",
      });
      expect(asMarkdown.content[0]?.text).toMatch(/takes its body in content/);
      const edits = await callTool(h, key, PAGE_TOOL_NAMES.updatePage, {
        pageId: page.id,
        edits: [{ kind: PAGE_EDIT_KINDS.append, markdown: "more" }],
      });
      expect(edits.content[0]?.text).toMatch(/no markdown form/);

      const outsider = await h.connect(h.ws.b, h.users.outsider);
      const foreign = await callTool(h, outsider.key, PAGE_TOOL_NAMES.readBoard, boardArgs);
      expect(foreign.content[0]?.text).toMatch(/not found/i);
    });
  });

  test("a canvas keeps notes and links, refuses a link to no board, and drops a removed board's links", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { key, rootPageId } = await seed(h);
      const content = canvasContent(["home", "pricing", "about"]);
      const args = { parentId: rootPageId, title: "Flow", kind: PAGE_KIND.canvas, content };
      const page = await call(h, key, PAGE_TOOL_NAMES.createPage, args, created);
      const note = {
        id: "n-1",
        x: 0,
        y: -400,
        w: 240,
        h: 160,
        text: "Ask for variants",
        color: "pink",
      };
      const links = [
        { id: "l-1", from: "home", to: "pricing", label: "Buy" },
        { id: "l-2", from: "pricing", to: "about", label: "" },
      ];
      const ops = [
        { kind: CANVAS_EDIT_KINDS.setNotes, notes: [note] },
        { kind: CANVAS_EDIT_KINDS.setLinks, links },
      ];
      await call(h, key, PAGE_TOOL_NAMES.editCanvas, { pageId: page.id, ops }, editOutput);
      const read = await call(h, key, PAGE_TOOL_NAMES.getPage, { pageId: page.id }, canvasOutput);
      expect(read.notes).toEqual([note]);
      expect(read.links).toEqual(links);

      const dangling = [{ id: "l-3", from: "home", to: "nowhere", label: "" }];
      const refused = await callTool(h, key, PAGE_TOOL_NAMES.editCanvas, {
        pageId: page.id,
        ops: [{ kind: CANVAS_EDIT_KINDS.setLinks, links: dangling }],
      });
      expect(refused.isError).toBe(true);
      expect(refused.content[0]?.text).toMatch(/must join two different boards/);

      const remove = [{ kind: CANVAS_EDIT_KINDS.removeBoard, board: "about" }];
      await call(h, key, PAGE_TOOL_NAMES.editCanvas, { pageId: page.id, ops: remove }, editOutput);
      const after = await call(h, key, PAGE_TOOL_NAMES.getPage, { pageId: page.id }, canvasOutput);
      expect(after.links).toEqual([links[0]]);
      expect(after.notes).toEqual([note]);
    });
  });

  test("search finds a canvas by a board's text and names the board, in its workspace only", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { key, rootPageId } = await seed(h);
      const content = canvasContent(["home", "pricing"]);
      const parent = { parentId: rootPageId, kind: PAGE_KIND.canvas, title: "Shop" };
      const page = await call(h, key, PAGE_TOOL_NAMES.createPage, { ...parent, content }, created);

      const outsider = await h.connect(h.ws.b, h.users.outsider);
      const space = { name: "Elsewhere" };
      const theirs = await call(h, outsider.key, PAGE_TOOL_NAMES.createSpace, space, spaceOutput);
      const foreign = { ...parent, parentId: theirs.rootPageId, content };
      await call(h, outsider.key, PAGE_TOOL_NAMES.createPage, foreign, created);

      const query = { query: BOARD_WORD, kind: PAGE_KIND.canvas };
      const found = await call(h, key, PAGE_TOOL_NAMES.searchPages, query, kindHits);
      expect(found.hits).toEqual([
        expect.objectContaining({
          pageId: page.id,
          kind: PAGE_KIND.canvas,
          sectionId: "pricing",
          heading: "Pricing",
        }),
      ]);
      const docsOnly = { query: BOARD_WORD, kind: PAGE_KIND.doc };
      expect((await call(h, key, PAGE_TOOL_NAMES.searchPages, docsOnly, kindHits)).hits).toEqual(
        [],
      );

      const path = workspacePath(h.ws.a, `/pages/search?q=${BOARD_WORD}&kind=${PAGE_KIND.canvas}`);
      const wire = await h.callMcpHost("GET", path, { as: h.users.editor });
      expect(wire.status).toBe(200);
      expect(httpHits.parse(wire.body).data).toEqual([
        expect.objectContaining({ pageId: page.id, kind: PAGE_KIND.canvas, sectionId: "pricing" }),
      ]);
    });
  });

  test("a table reads back as the same markdown, its cells are searchable, and an over-wide one is refused", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { key, rootPageId } = await seed(h);
      const args = { parentId: rootPageId, title: "Gear", markdown: TABLE_PAGE };
      const page = await call(h, key, PAGE_TOOL_NAMES.createPage, args, created);
      expect(await storedMarkdown(h, page.id)).toBe(TABLE_PAGE);
      const parts = await readAll(h, key, { pageId: page.id });
      expect(parts.map((part) => part.text).join("")).toBe(TABLE_PAGE);
      const edits = [{ kind: PAGE_EDIT_KINDS.replaceAll, markdown: TABLE_PAGE }];
      await call(h, key, PAGE_TOOL_NAMES.updatePage, { pageId: page.id, edits }, created);
      expect(await storedMarkdown(h, page.id)).toBe(TABLE_PAGE);
      expect(await search(h, key, CELL_WORD)).toMatchObject([{ pageId: page.id }]);

      const columns = PAGE_LIMITS.tableColumns + 1;
      const row = (cell: string) => `|${` ${cell} |`.repeat(columns)}`;
      const wide = [row("h"), row("-"), row("x")].join("\n");
      const before = auditRows(h, PAGE_AUDIT_ACTIONS.created).length;
      const refused = await callTool(h, key, PAGE_TOOL_NAMES.createPage, {
        parentId: rootPageId,
        title: "Too wide",
        markdown: wide,
      });
      expect(refused.isError).toBe(true);
      expect(refused.content[0]?.text).toContain(`at most ${PAGE_LIMITS.tableColumns} columns`);
      expect(auditRows(h, PAGE_AUDIT_ACTIONS.created).length).toBe(before);
    });
  });

  test("another workspace's page is not found, unsearchable, and takes no batch", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { rootPageId, pageId } = await seed(h);
      const outsider = await h.connect(h.ws.b, h.users.outsider);
      const before = auditRows(h, PAGE_AUDIT_ACTIONS.created).length;

      const read = await callTool(h, outsider.key, PAGE_TOOL_NAMES.readPage, { pageId });
      expect(read.content[0]?.text).toMatch(/not found/i);
      expect(await search(h, outsider.key, UNIQUE_WORD)).toEqual([]);
      const batch = { parentId: rootPageId, items: WIKI };
      const refused = await callTool(h, outsider.key, PAGE_TOOL_NAMES.createPages, batch);
      expect(refused.content[0]?.text).toMatch(/not found/i);
      expect(auditRows(h, PAGE_AUDIT_ACTIONS.created).length).toBe(before);
    });
  });
});
