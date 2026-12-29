import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import {
  CANVAS_CONTENT_VERSION,
  EMBED_VERSION_MODE,
  formatRef,
  PAGE_ERROR_CODES,
  PAGE_KIND,
  pageRef,
} from "@khizana/shared/host";
import { fileContentPath } from "@khizana/shared/sent-links";
import { z } from "zod";
import { errorShape, type HostHarness, withHost, workspacePath } from "./testing/host-harness";

const spaceBody = z.object({ id: z.string(), rootPageId: z.string() });
const pageBody = z.object({ id: z.string(), docVersion: z.number() });
const linksBody = z.object({
  data: z.array(
    z.object({
      link: z.object({ from: z.object({ id: z.string() }), targetState: z.string() }),
      far: z.object({ state: z.string() }),
    }),
  ),
});
const searchBody = z.object({ data: z.array(z.object({ ref: z.object({ id: z.string() }) })) });
const fileBody = z.object({
  id: z.string(),
  href: z.string(),
  record: z.object({ kind: z.string(), id: z.string() }).nullable(),
});
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function mentionDoc(targetId: string, word: string) {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        attrs: { id: "b1" },
        content: [
          { type: "text", text: `${word} see ` },
          { type: "mention", attrs: { ref: formatRef(pageRef(targetId)), label: "Target" } },
        ],
      },
    ],
  };
}

interface Seeded {
  readonly rootId: string;
  readonly sourceId: string;
  readonly targetId: string;
}

async function seed(h: HostHarness): Promise<Seeded> {
  const as = h.users.editor;
  const space = spaceBody.parse(
    (await h.call("POST", workspacePath(h.ws.a, "/spaces"), { as, body: { name: "Notes" } })).body,
  );
  const create = async (title: string) =>
    pageBody.parse(
      (
        await h.call("POST", workspacePath(h.ws.a, "/pages"), {
          as,
          body: { parentId: space.rootPageId, title },
        })
      ).body,
    ).id;
  return {
    rootId: space.rootPageId,
    sourceId: await create("Source"),
    targetId: await create("Target"),
  };
}

function backlinks(h: HostHarness, pageId: string, as: string, workspaceId = h.ws.a) {
  const query = new URLSearchParams({ anchor: formatRef(pageRef(pageId)), direction: "incoming" });
  return h.call("GET", workspacePath(workspaceId, `/links?${query}`), { as });
}

function outgoing(h: HostHarness, pageId: string) {
  const query = new URLSearchParams({ anchor: formatRef(pageRef(pageId)), direction: "outgoing" });
  return h.call("GET", workspacePath(h.ws.a, `/links?${query}`), { as: h.users.editor });
}

function search(h: HostHarness, text: string, as: string, workspaceId = h.ws.a) {
  const query = new URLSearchParams({ q: text });
  return h.call("GET", workspacePath(workspaceId, `/search?${query}`), { as });
}

describe("page mentions, backlinks and search", () => {
  test("a mention shows as a backlink; the trash tombstones it and restore brings it back", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const saved = await h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.sourceId}`), {
        as: h.users.editor,
        body: { doc: mentionDoc(s.targetId, "lanterns"), docVersion: 1 },
      });
      expect(saved.status).toBe(200);
      const incoming = linksBody.parse((await backlinks(h, s.targetId, h.users.viewer)).body);
      expect(incoming.data.map((entry) => entry.link.from.id)).toEqual([s.sourceId]);

      await h.call("POST", workspacePath(h.ws.a, `/pages/${s.targetId}/archive`), {
        as: h.users.editor,
      });
      // A page in the trash does not resolve for anyone, so the far end reads as unavailable;
      // the link itself carries the tombstone.
      const tombstoned = linksBody.parse((await outgoing(h, s.sourceId)).body);
      expect(tombstoned.data[0]?.link.targetState).toBe("deleted");
      expect(tombstoned.data[0]?.far.state).toBe("unavailable");

      await h.call("POST", workspacePath(h.ws.a, `/pages/${s.targetId}/restore`), {
        as: h.users.editor,
      });
      const live = linksBody.parse((await outgoing(h, s.sourceId)).body);
      expect(live.data[0]?.link.targetState).toBe("live");
      expect(live.data[0]?.far.state).toBe("available");
    });
  });

  test("search finds a page by body text for members only, and not while it is in the trash", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      await h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.sourceId}`), {
        as: h.users.editor,
        body: { doc: mentionDoc(s.targetId, "lanterns"), docVersion: 1 },
      });
      const found = searchBody.parse((await search(h, "lanterns", h.users.viewer)).body);
      expect(found.data.map((hit) => hit.ref.id)).toEqual([s.sourceId]);
      const elsewhere = searchBody.parse(
        (await search(h, "lanterns", h.users.outsider, h.ws.b)).body,
      );
      expect(elsewhere.data).toEqual([]);
      expect((await search(h, "lanterns", h.users.outsider)).status).toBe(404);

      await h.call("POST", workspacePath(h.ws.a, `/pages/${s.sourceId}/archive`), {
        as: h.users.editor,
      });
      expect(searchBody.parse((await search(h, "lanterns", h.users.viewer)).body).data).toEqual([]);
    });
  });

  test("another workspace cannot read a page's backlinks", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      expect((await backlinks(h, s.targetId, h.users.outsider, h.ws.b)).status).toBe(404);
      expect((await backlinks(h, s.targetId, h.users.outsider)).status).toBe(404);
    });
  });
});

describe("page file links", () => {
  test("a file block linking anywhere but its own stored file is refused on save", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const save = (block: Record<string, unknown>) =>
        h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.sourceId}`), {
          as: h.users.editor,
          body: { doc: { type: "doc", content: [block] }, docVersion: 1 },
        });
      const script = {
        type: "file",
        attrs: { id: "f", fileId: "f1", href: "javascript:alert(1)" },
      };
      const external = {
        type: "image",
        attrs: { id: "i", fileId: "f1", src: "https://evil.example/a.png" },
      };
      expect((await save(script)).status).toBe(422);
      expect((await save(external)).status).toBe(422);
    });
  });
});

describe("narrowed callers", () => {
  test("a call narrowed to other apps cannot reach pages through search, refs, links or files", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      await h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.sourceId}`), {
        as: h.users.editor,
        body: { doc: mentionDoc(s.targetId, "lanterns"), docVersion: 1 },
      });
      const { search: searchUseCases, references } = h.host().useCases;
      const wide = h.ctx(h.ws.a, h.users.editor);
      const narrow = { ...wide, miniAppScope: ["callpractice"] };
      expect(await searchUseCases.searchWorkspace(wide, { text: "lanterns" })).toHaveLength(1);
      expect(await searchUseCases.searchWorkspace(narrow, { text: "lanterns" })).toEqual([]);
      const [resolved] = await references.resolveRefs(narrow, { refs: [pageRef(s.targetId)] });
      expect(resolved?.state).toBe("unavailable");
      const anchor = { anchor: pageRef(s.targetId), direction: "incoming" as const };
      await expect(references.listLinks(narrow, anchor)).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});

describe("page files", () => {
  test("an uploaded image joins the page on save and is hidden while the page is in the trash", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const query = new URLSearchParams({ app: "platform", name: "lantern.png" });
      const uploaded = await h.fetch(
        workspacePath(h.ws.a, `/files?${query}`),
        {
          method: "POST",
          headers: { "content-type": "image/png", "content-length": String(PNG_BYTES.byteLength) },
          body: PNG_BYTES,
        },
        h.users.editor,
      );
      expect(uploaded.status).toBe(201);
      const file = fileBody.parse(await uploaded.json());
      const doc = {
        type: "doc",
        content: [
          {
            type: "image",
            attrs: { id: "i1", fileId: file.id, src: fileContentPath(h.ws.a, file.id) },
          },
        ],
      };
      const saved = await h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.sourceId}`), {
        as: h.users.editor,
        body: { doc, docVersion: 1 },
      });
      expect(saved.status).toBe(200);
      const filePath = workspacePath(h.ws.a, `/files/${file.id}`);
      const attached = fileBody.parse((await h.call("GET", filePath, { as: h.users.viewer })).body);
      expect(attached.record).toEqual({ kind: "page", id: s.sourceId });
      const narrow = { ...h.ctx(h.ws.a, h.users.viewer), miniAppScope: ["callpractice"] };
      const narrowRead = h.host().useCases.files.member.readFile(narrow, file.id);
      await expect(narrowRead).rejects.toBeInstanceOf(NotFoundError);

      await h.call("POST", workspacePath(h.ws.a, `/pages/${s.sourceId}/archive`), {
        as: h.users.editor,
      });
      expect((await h.call("GET", filePath, { as: h.users.viewer })).status).toBe(404);
    });
  });
});

const boardEmbedBody = z.object({
  state: z.literal("ready"),
  version: z.number(),
  latestVersion: z.number(),
  stale: z.boolean(),
  board: z.object({ id: z.string(), html: z.string() }),
});
const docEmbedBody = z.object({
  state: z.literal("ready"),
  markdown: z.object({ text: z.string() }),
  embeds: z.array(z.object({ pageId: z.string(), mode: z.string() })),
});
const embedSummaries = z.object({
  embeds: z.array(z.object({ blockId: z.string(), stale: z.boolean() })),
});
const markdownBody = z.object({ markdown: z.string() });

function boards(html: string) {
  return {
    v: CANVAS_CONTENT_VERSION,
    styles: "",
    boards: [{ id: "home", title: "Home", x: 0, y: 0, w: 1440, h: 900, html }],
  };
}

function embedsDoc(canvasId: string) {
  return {
    type: "doc",
    content: [
      {
        type: "embed",
        attrs: { id: "e1", page: canvasId, target: "home", mode: "pinned", version: 1 },
      },
      { type: "embed", attrs: { id: "e2", page: canvasId, target: "home", mode: "latest" } },
    ],
  };
}

async function createCanvas(h: HostHarness, parentId: string, as: string) {
  const created = await h.call("POST", workspacePath(h.ws.a, "/pages"), {
    as,
    body: { parentId, title: "Launch site", kind: PAGE_KIND.canvas, content: boards("<p>v1</p>") },
  });
  return pageBody.parse(created.body).id;
}

describe("page embeds", () => {
  test("a pinned embed shows its version and goes stale; latest follows; backlinks show the doc", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const canvasId = await createCanvas(h, s.rootId, h.users.editor);
      const sourcePath = workspacePath(h.ws.a, `/pages/${s.sourceId}`);
      const saved = await h.call("PATCH", sourcePath, {
        as: h.users.editor,
        body: { doc: embedsDoc(canvasId), docVersion: 1 },
      });
      expect(saved.status).toBe(200);
      // Another member's save, so the debounce keeps version 1 instead of folding it into 2.
      await h.call("PATCH", workspacePath(h.ws.a, `/pages/${canvasId}`), {
        as: h.users.owner,
        body: { content: boards("<p>v2</p>"), docVersion: 1 },
      });

      const resolve = async (blockId: string) =>
        boardEmbedBody.parse(
          (await h.call("GET", `${sourcePath}/embeds/${blockId}`, { as: h.users.viewer })).body,
        );
      expect(await resolve("e1")).toMatchObject({
        version: 1,
        latestVersion: 2,
        stale: true,
        board: { id: "home", html: "<p>v1</p>" },
      });
      expect(await resolve("e2")).toMatchObject({
        version: 2,
        stale: false,
        board: { html: "<p>v2</p>" },
      });
      const page = await h.call("GET", sourcePath, { as: h.users.viewer });
      expect(embedSummaries.parse(page.body).embeds).toEqual([
        expect.objectContaining({ blockId: "e1", stale: true }),
        expect.objectContaining({ blockId: "e2", stale: false }),
      ]);

      const used = await h.call(
        "GET",
        workspacePath(
          h.ws.a,
          `/links?${new URLSearchParams({
            anchor: formatRef(pageRef(canvasId)),
            direction: "incoming",
            kind: "embeds",
          })}`,
        ),
        { as: h.users.viewer },
      );
      expect(linksBody.parse(used.body).data.map((entry) => entry.link.from.id)).toEqual([
        s.sourceId,
      ]);
    });
  });

  test("a page of another workspace cannot be embedded, and reads like one that does not exist", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const theirSpace = spaceBody.parse(
        (
          await h.call("POST", workspacePath(h.ws.b, "/spaces"), {
            as: h.users.outsider,
            body: { name: "Theirs" },
          })
        ).body,
      );
      const embedOf = (pageId: string) => ({
        type: "doc",
        content: [{ type: "embed", attrs: { id: "e1", page: pageId, mode: "latest" } }],
      });
      const save = (pageId: string) =>
        h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.sourceId}`), {
          as: h.users.editor,
          body: { doc: embedOf(pageId), docVersion: 1 },
        });
      const foreign = errorShape(await save(theirSpace.rootPageId));
      const missing = errorShape(await save(crypto.randomUUID()));
      expect(foreign).toMatchObject({ status: 422, code: PAGE_ERROR_CODES.embedTargetUnknown });
      expect(missing).toMatchObject({ status: foreign.status, code: foreign.code });
    });
  });

  test("an embedded doc that embeds again shows the inner embed as a placeholder only", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const canvasId = await createCanvas(h, s.rootId, h.users.editor);
      const embedLine = `![embed](${formatRef({ ...pageRef(canvasId), version: "1" })} "home")`;
      const targetPath = workspacePath(h.ws.a, `/pages/${s.targetId}`);
      const edited = await h.call("POST", `${targetPath}/edits`, {
        as: h.users.editor,
        body: { edits: [{ kind: "append", markdown: `Inner words\n\n${embedLine}` }] },
      });
      expect(markdownBody.parse(edited.body).markdown).toContain(embedLine);
      const outer = {
        type: "doc",
        content: [{ type: "embed", attrs: { id: "outer", page: s.targetId, mode: "latest" } }],
      };
      const sourcePath = workspacePath(h.ws.a, `/pages/${s.sourceId}`);
      await h.call("PATCH", sourcePath, {
        as: h.users.editor,
        body: { doc: outer, docVersion: 1 },
      });

      const resolved = await h.call("GET", `${sourcePath}/embeds/outer`, { as: h.users.viewer });
      const shown = docEmbedBody.parse(resolved.body);
      expect(shown.markdown.text).toContain("Inner words");
      expect(shown.markdown.text).toContain(embedLine);
      expect(shown.embeds).toEqual([
        expect.objectContaining({ pageId: canvasId, mode: EMBED_VERSION_MODE.pinned }),
      ]);
      expect(JSON.stringify(resolved.body)).not.toContain("<p>v1</p>");
    });
  });
});
