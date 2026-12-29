import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { type HostHarness, withHost, workspacePath } from "./testing/host-harness";

const spaceBody = z.object({ id: z.string(), rootPageId: z.string() });
const versionsBody = z.object({ data: z.array(z.object({ version: z.number() })) });
const markdownBody = z.object({
  page: z.object({ id: z.string(), docVersion: z.number() }),
  markdown: z.string(),
  blocks: z.array(z.object({ id: z.string() })),
});
const exportBody = z.object({
  app: z.literal("platform"),
  items: z.array(
    z.object({
      space: z.string(),
      path: z.array(z.string()),
      title: z.string(),
      markdown: z.string(),
    }),
  ),
});
const importBody = z.object({ created: z.number(), replayed: z.boolean() });
const EXPORT_PATH = "/data/platform/exports/pages_markdown";
const IMPORT_PATH = "/data/platform/imports/pages_markdown";

async function space(h: HostHarness, name: string) {
  const created = await h.call("POST", workspacePath(h.ws.a, "/spaces"), {
    as: h.users.editor,
    body: { name },
  });
  return spaceBody.parse(created.body);
}

function edit(h: HostHarness, pageId: string, markdown: string, as: string = h.users.editor) {
  return h.call("POST", workspacePath(h.ws.a, `/pages/${pageId}/edits`), {
    as,
    body: { edits: [{ kind: "append", markdown }] },
  });
}

function postJson(h: HostHarness, path: string, body: unknown, as: string) {
  const text = JSON.stringify(body);
  return h.fetch(
    workspacePath(h.ws.a, path),
    {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(text.length) },
      body: text,
    },
    as,
  );
}

describe("page markdown and history over HTTP", () => {
  test("edits by markdown, lists versions and restores an earlier one", async () => {
    await withHost({ apps: [] }, async (h) => {
      const { rootPageId } = await space(h, "Notes");
      const first = markdownBody.parse((await edit(h, rootPageId, "first")).body);
      expect(first.markdown).toBe("first");
      await edit(h, rootPageId, "second", h.users.owner);
      const versions = await h.call("GET", workspacePath(h.ws.a, `/pages/${rootPageId}/versions`), {
        as: h.users.viewer,
      });
      expect(versionsBody.parse(versions.body).data.map((v) => v.version)).toEqual([3, 2]);
      const restored = await h.call(
        "POST",
        workspacePath(h.ws.a, `/pages/${rootPageId}/versions/2/restore`),
        { as: h.users.editor },
      );
      expect(restored.status).toBe(200);
      const read = await h.call("GET", workspacePath(h.ws.a, `/pages/${rootPageId}/markdown`), {
        as: h.users.viewer,
      });
      expect(markdownBody.parse(read.body).markdown).toBe("first");
      const viewerRestore = await h.call(
        "POST",
        workspacePath(h.ws.a, `/pages/${rootPageId}/versions/2/restore`),
        { as: h.users.viewer },
      );
      expect(viewerRestore.status).toBe(403);
      const outsider = await h.call("GET", workspacePath(h.ws.b, `/pages/${rootPageId}/versions`), {
        as: h.users.outsider,
      });
      expect(outsider.status).toBe(404);
    });
  });

  test("a note over HTTP lands in the inbox page", async () => {
    await withHost({ apps: [] }, async (h) => {
      const { rootPageId } = await space(h, "Notes");
      const noted = await h.call("POST", workspacePath(h.ws.a, "/notes"), {
        as: h.users.editor,
        body: { text: "buy lanterns" },
      });
      expect(noted.body).toEqual({ pageId: rootPageId, title: "Notes" });
    });
  });
});

describe("pages through the host data transfer", () => {
  test("export, then import into the workspace, gives the same pages again; a repeat replays", async () => {
    await withHost({ apps: [] }, async (h) => {
      const { rootPageId } = await space(h, "Notes");
      await edit(h, rootPageId, "# Plan\n\nhello");
      const exported = await h.call("GET", workspacePath(h.ws.a, EXPORT_PATH), {
        as: h.users.viewer,
      });
      const file = exportBody.parse(exported.body);
      expect(file.items).toEqual([
        { space: "Notes", path: [], title: "Notes", markdown: "# Plan\n\nhello" },
      ]);

      const imported = await postJson(h, IMPORT_PATH, exported.body, h.users.editor);
      expect(importBody.parse(await imported.json())).toEqual({ created: 1, replayed: false });
      const again = await postJson(h, IMPORT_PATH, exported.body, h.users.editor);
      expect(importBody.parse(await again.json()).replayed).toBe(true);

      const tree = await h.call("GET", workspacePath(h.ws.a, `/spaces`), { as: h.users.viewer });
      expect(tree.status).toBe(200);
      const second = exportBody.parse(
        (await h.call("GET", workspacePath(h.ws.a, EXPORT_PATH), { as: h.users.viewer })).body,
      );
      expect(second.items.map((item) => item.markdown)).toEqual([
        "# Plan\n\nhello",
        "# Plan\n\nhello",
      ]);
    });
  });

  test("a viewer cannot import and another workspace cannot export", async () => {
    await withHost({ apps: [] }, async (h) => {
      const file = { format: "khizana.data", version: 1, items: [] };
      expect((await postJson(h, IMPORT_PATH, file, h.users.viewer)).status).toBe(403);
      expect(
        (await h.call("GET", workspacePath(h.ws.a, EXPORT_PATH), { as: h.users.outsider })).status,
      ).toBe(404);
    });
  });
});
