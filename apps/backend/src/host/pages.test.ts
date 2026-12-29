import { describe, expect, test } from "bun:test";
import {
  CANVAS_CONTENT_VERSION,
  CANVAS_LIMITS,
  PAGE_ERROR_CODES,
  PAGE_KIND,
  PAGE_KINDS,
  PAGE_LIMITS,
} from "@khizana/shared/host";
import { z } from "zod";
import { SPACE_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { PAGE_KIND_ADAPTERS } from "../modules/pages/adapters/page-kinds";
import { largestBody } from "../modules/pages/application/page-kinds/resolve-kind";
import { errorShape, type HostHarness, withHost, workspacePath } from "./testing/host-harness";

const MAX_BODY_BYTES = largestBody(PAGE_KIND_ADAPTERS);

const spaceBody = z.object({ id: z.string(), rootPageId: z.string() });
const pageBody = z.object({
  id: z.string(),
  kind: z.enum(PAGE_KINDS),
  docVersion: z.number(),
  parentId: z.string().nullable(),
  spaceId: z.string(),
  archivedAt: z.string().nullable(),
  ancestors: z.array(z.object({ id: z.string() })),
});
const listBody = z.object({ data: z.array(z.object({ id: z.string() })) });
const canvasBody = pageBody.extend({
  content: z.object({ boards: z.array(z.object({ html: z.string() })) }),
});
const versionsBody = z.object({ data: z.array(z.object({ version: z.number() })) });
const kindListBody = z.object({
  data: z.array(z.object({ id: z.string(), kind: z.enum(PAGE_KINDS) })),
});

interface Seeded {
  readonly spaceId: string;
  readonly rootId: string;
  readonly pageId: string;
}

function doc(text: string) {
  return { type: "doc", content: [{ type: "paragraph", attrs: { id: "b1" }, text }] };
}

function boards(html: string) {
  return {
    v: CANVAS_CONTENT_VERSION,
    styles: "h1 { color: teal; }",
    boards: [{ id: "home", title: "Home", x: 0, y: 0, w: 1440, h: 900, html }],
  };
}

async function seed(h: HostHarness): Promise<Seeded> {
  const as = h.users.editor;
  const space = await h.call("POST", workspacePath(h.ws.a, "/spaces"), {
    as,
    body: { name: "Notes", accent: "indigo" },
  });
  expect(space.status).toBe(201);
  const { id: spaceId, rootPageId: rootId } = spaceBody.parse(space.body);
  const created = await h.call("POST", workspacePath(h.ws.a, "/pages"), {
    as,
    body: { parentId: rootId, title: "Plan" },
  });
  expect(created.status).toBe(201);
  return { spaceId, rootId, pageId: pageBody.parse(created.body).id };
}

interface Route {
  readonly name: string;
  readonly method: string;
  readonly path: (s: Seeded) => string;
  readonly body?: (s: Seeded) => unknown;
  /** Names no page or space, so a member of another workspace gets their own empty answer. */
  readonly workspaceLevel?: true;
}

const READS: readonly Route[] = [
  { name: "list spaces", method: "GET", path: () => "/spaces", workspaceLevel: true },
  { name: "get space", method: "GET", path: (s) => `/spaces/${s.spaceId}` },
  { name: "list pages", method: "GET", path: (s) => `/spaces/${s.spaceId}/pages` },
  { name: "get page", method: "GET", path: (s) => `/pages/${s.pageId}` },
  { name: "trash", method: "GET", path: () => "/trash", workspaceLevel: true },
];

const WRITES: readonly Route[] = [
  {
    name: "create space",
    method: "POST",
    path: () => "/spaces",
    body: () => ({ name: "x" }),
    workspaceLevel: true,
  },
  {
    name: "update space",
    method: "PATCH",
    path: (s) => `/spaces/${s.spaceId}`,
    body: () => ({ name: "x" }),
  },
  { name: "delete space", method: "DELETE", path: (s) => `/spaces/${s.spaceId}` },
  {
    name: "create page",
    method: "POST",
    path: () => "/pages",
    body: (s) => ({ parentId: s.rootId }),
  },
  {
    name: "update page",
    method: "PATCH",
    path: (s) => `/pages/${s.pageId}`,
    body: () => ({ doc: doc("x"), docVersion: 1 }),
  },
  {
    name: "move page",
    method: "POST",
    path: (s) => `/pages/${s.pageId}/move`,
    body: (s) => ({ parentId: s.rootId, position: 0 }),
  },
  { name: "archive page", method: "POST", path: (s) => `/pages/${s.pageId}/archive` },
  { name: "restore page", method: "POST", path: (s) => `/pages/${s.pageId}/restore` },
];

const BY_ID = [...READS, ...WRITES].filter((route) => route.workspaceLevel !== true);

function callAs(h: HostHarness, route: Route, s: Seeded, as: string, workspaceId = h.ws.a) {
  return h.call(route.method, workspacePath(workspaceId, route.path(s)), {
    as,
    body: route.body?.(s),
  });
}

describe("pages over HTTP", () => {
  test("a space, a nested page, a body write, a stale write and the trash", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const as = h.users.editor;
      const pagePath = workspacePath(h.ws.a, `/pages/${s.pageId}`);
      const saved = await h.call("PATCH", pagePath, { as, body: { doc: doc("a"), docVersion: 1 } });
      expect(pageBody.parse(saved.body)).toMatchObject({ docVersion: 2 });
      const stale = await h.call("PATCH", pagePath, { as, body: { doc: doc("b"), docVersion: 1 } });
      expect(errorShape(stale)).toMatchObject({
        status: 409,
        code: PAGE_ERROR_CODES.versionConflict,
      });

      const archived = await h.call("POST", `${pagePath}/archive`, { as });
      expect(pageBody.parse(archived.body).archivedAt).not.toBeNull();
      const trash = await h.call("GET", workspacePath(h.ws.a, "/trash"), { as });
      expect(listBody.parse(trash.body).data.map((p) => p.id)).toEqual([s.pageId]);
      const restored = await h.call("POST", `${pagePath}/restore`, { as });
      expect(pageBody.parse(restored.body)).toMatchObject({ archivedAt: null, parentId: s.rootId });

      const tree = await h.call("GET", workspacePath(h.ws.a, `/spaces/${s.spaceId}/pages`), { as });
      expect(listBody.parse(tree.body).data.map((p) => p.id)).toEqual([s.rootId, s.pageId]);
      const actions = h.audit.events.map((event) => event.action);
      expect(actions).toEqual([
        "space.created",
        "page.created",
        "page.updated",
        "page.updated",
        "page.archived",
        "page.restored",
      ]);
      expect(h.audit.events[3]).toMatchObject({
        result: "failure",
        reason: "pages.version_conflict",
      });
      expect(JSON.stringify(h.audit.events)).not.toContain('"paragraph"');
    });
  });

  test("deleting a space trashes its tree and unpins it; restoring the root brings it back", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const as = h.users.editor;
      const spacesPath = workspacePath(h.ws.a, "/spaces");
      const pinsPath = workspacePath(h.ws.a, "/space-pins");
      await h.call("PUT", `${pinsPath}/${s.spaceId}`, { as });
      const spaceIds = async (path: string) =>
        listBody.parse((await h.call("GET", path, { as })).body).data.map((item) => item.id);

      const deleted = await h.call("DELETE", `${spacesPath}/${s.spaceId}`, { as });
      expect(spaceBody.parse(deleted.body)).toMatchObject({ id: s.spaceId, rootPageId: s.rootId });
      expect(await spaceIds(spacesPath)).toEqual([]);
      expect(await spaceIds(pinsPath)).toEqual([]);
      expect(await spaceIds(workspacePath(h.ws.a, "/trash"))).toEqual([s.rootId]);
      const again = await h.call("DELETE", `${spacesPath}/${s.spaceId}`, { as });
      expect(again.status).toBe(200);

      const rootPath = workspacePath(h.ws.a, `/pages/${s.rootId}`);
      expect((await h.call("POST", `${rootPath}/restore`, { as })).status).toBe(200);
      expect(await spaceIds(spacesPath)).toEqual([s.spaceId]);
      expect(await spaceIds(pinsPath)).toEqual([s.spaceId]);
      expect(await spaceIds(`${spacesPath}/${s.spaceId}/pages`)).toEqual([s.rootId, s.pageId]);
      const deletes = h.audit.events.filter(
        (event) => event.action === SPACE_AUDIT_ACTIONS.deleted,
      );
      expect(deletes.map((event) => event.result)).toEqual(["success"]);
    });
  });

  test("a page's kind: set on create, fixed after, and a canvas keeps its boards", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const as = h.users.editor;
      const pagesPath = workspacePath(h.ws.a, "/pages");
      const created = await h.call("POST", pagesPath, {
        as,
        body: { parentId: s.rootId, kind: PAGE_KIND.doc, doc: doc("a") },
      });
      expect(created.status).toBe(201);
      const { id } = pageBody.parse(created.body);
      const read = await h.call("GET", workspacePath(h.ws.a, `/pages/${id}`), { as });
      expect(pageBody.parse(read.body).kind).toBe(PAGE_KIND.doc);

      const canvas = await h.call("POST", pagesPath, {
        as,
        body: { parentId: s.rootId, kind: PAGE_KIND.canvas, content: boards("<h1>Hello</h1>") },
      });
      expect(canvas.status).toBe(201);
      const canvasId = pageBody.parse(canvas.body).id;
      const canvasPath = workspacePath(h.ws.a, `/pages/${canvasId}`);
      const fetched = canvasBody.parse((await h.call("GET", canvasPath, { as })).body);
      expect(fetched).toMatchObject({ kind: PAGE_KIND.canvas, docVersion: 1 });
      expect(fetched.content.boards[0]?.html).toBe("<h1>Hello</h1>");
      expect(fetched).not.toHaveProperty("doc");
      const tree = await h.call("GET", workspacePath(h.ws.a, `/spaces/${s.spaceId}/pages`), { as });
      expect(kindListBody.parse(tree.body).data.map((p) => p.kind)).toEqual([
        PAGE_KIND.doc,
        PAGE_KIND.doc,
        PAGE_KIND.doc,
        PAGE_KIND.canvas,
      ]);

      const updated = await h.call("PATCH", canvasPath, {
        as: h.users.owner,
        body: { content: boards("<h1>Changed</h1>"), docVersion: 1 },
      });
      expect(canvasBody.parse(updated.body).content.boards[0]?.html).toBe("<h1>Changed</h1>");
      const versions = await h.call("GET", `${canvasPath}/versions`, { as });
      expect(versionsBody.parse(versions.body).data.map((v) => v.version)).toEqual([2, 1]);
      const restored = await h.call("POST", `${canvasPath}/versions/1/restore`, { as });
      expect(canvasBody.parse(restored.body)).toMatchObject({ docVersion: 3 });
      expect(canvasBody.parse(restored.body).content.boards[0]?.html).toBe("<h1>Hello</h1>");

      const misfiled = await h.call("PATCH", canvasPath, {
        as,
        body: { doc: doc("x"), docVersion: 3 },
      });
      expect(errorShape(misfiled)).toMatchObject({
        status: 422,
        code: PAGE_ERROR_CODES.kindMismatch,
      });
      const onDoc = await h.call("PATCH", workspacePath(h.ws.a, `/pages/${id}`), {
        as,
        body: { content: boards("<p>x</p>"), docVersion: 1 },
      });
      expect(errorShape(onDoc)).toMatchObject({ status: 422, code: PAGE_ERROR_CODES.kindMismatch });
      const markdown = await h.call("GET", `${canvasPath}/markdown`, { as });
      expect(errorShape(markdown)).toMatchObject({
        status: 422,
        code: PAGE_ERROR_CODES.kindMismatch,
      });
      const oversized = await h.call("PATCH", canvasPath, {
        as,
        body: { content: boards("x".repeat(CANVAS_LIMITS.boardHtmlChars + 1)), docVersion: 3 },
      });
      expect(oversized.status).toBe(422);

      const rekind = await h.call("PATCH", workspacePath(h.ws.a, `/pages/${id}`), {
        as,
        body: { kind: PAGE_KIND.canvas },
      });
      expect(rekind.status).toBe(422);
      for (const pageId of [id, canvasId]) {
        const outsider = await h.call("GET", workspacePath(h.ws.b, `/pages/${pageId}`), {
          as: h.users.outsider,
        });
        expect(outsider.status).toBe(404);
      }
    });
  });

  test("a request body declared over the cap is refused before it is parsed", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const oversized = "{".repeat(MAX_BODY_BYTES + 20_000);
      const response = await h.fetch(
        workspacePath(h.ws.a, `/pages/${s.pageId}`),
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            "content-length": String(oversized.length),
          },
          body: oversized,
        },
        h.users.editor,
      );
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({ code: PAGE_ERROR_CODES.tooLarge });
    });
  });

  test("a chunked body with no declared length is refused once it passes the cap", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const chunk = new TextEncoder().encode("{".repeat(65_536));
      const chunks = Math.ceil((MAX_BODY_BYTES + 20_000) / chunk.byteLength);
      let sent = 0;
      const limited = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (sent >= chunks) {
            controller.close();
            return;
          }
          sent += 1;
          controller.enqueue(chunk);
        },
      });
      const response = await h.fetch(
        workspacePath(h.ws.a, `/pages/${s.pageId}`),
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: limited,
          duplex: "half",
        } as RequestInit,
        h.users.editor,
      );
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({ code: PAGE_ERROR_CODES.tooLarge });
    });
  });

  test("a body over the cap is a 422 with its own code", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const big = doc("x".repeat(PAGE_LIMITS.docMaxBytes));
      const result = await h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.pageId}`), {
        as: h.users.editor,
        body: { doc: big, docVersion: 1 },
      });
      expect(errorShape(result)).toMatchObject({ status: 422, code: PAGE_ERROR_CODES.tooLarge });
    });
  });

  test("a block without an id and a malformed page id are refused before the use case", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const noId = { type: "doc", content: [{ type: "paragraph" }] };
      const result = await h.call("PATCH", workspacePath(h.ws.a, `/pages/${s.pageId}`), {
        as: h.users.editor,
        body: { doc: noId, docVersion: 1 },
      });
      expect(result.status).toBe(422);
      const malformed = await h.call("GET", workspacePath(h.ws.a, "/pages/not-a-uuid"), {
        as: h.users.editor,
      });
      expect(malformed.status).toBe(422);
    });
  });
});

describe("pages tenancy over HTTP", () => {
  test.each(BY_ID)("$name: another workspace's id is 404", async (route) => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const result = await callAs(h, route, s, h.users.outsider, h.ws.b);
      expect(result.status).toBe(404);
    });
  });

  test.each([...READS, ...WRITES])("$name: a non-member is 404", async (route) => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      expect((await callAs(h, route, s, h.users.outsider)).status).toBe(404);
    });
  });

  test.each(WRITES)("$name: a viewer is 403", async (route) => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      expect((await callAs(h, route, s, h.users.viewer)).status).toBe(403);
    });
  });

  test.each(READS)("$name: a viewer may read", async (route) => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      expect((await callAs(h, route, s, h.users.viewer)).status).toBe(200);
    });
  });

  test("another workspace's lists hold nothing of this one", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      for (const route of READS.filter((r) => r.workspaceLevel === true)) {
        const result = await callAs(h, route, s, h.users.outsider, h.ws.b);
        expect(listBody.parse(result.body).data).toEqual([]);
      }
    });
  });

  test("pins are the member's own; another workspace's space is 404", async () => {
    await withHost({ apps: [] }, async (h) => {
      const s = await seed(h);
      const pinPath = workspacePath(h.ws.a, `/space-pins/${s.spaceId}`);
      const pinned = await h.call("PUT", pinPath, { as: h.users.viewer });
      expect(listBody.parse(pinned.body).data.map((p) => p.id)).toEqual([s.spaceId]);
      const editorPins = await h.call("GET", workspacePath(h.ws.a, "/space-pins"), {
        as: h.users.editor,
      });
      expect(listBody.parse(editorPins.body).data).toEqual([]);
      const theirs = workspacePath(h.ws.b, `/space-pins/${s.spaceId}`);
      expect((await h.call("PUT", theirs, { as: h.users.outsider })).status).toBe(404);
      expect((await h.call("PUT", pinPath, { as: h.users.outsider })).status).toBe(404);
      expect((await h.call("DELETE", pinPath, { as: h.users.outsider })).status).toBe(404);
    });
  });

  test("an unauthenticated call is 401", async () => {
    await withHost({ apps: [] }, async (h) => {
      const result = await h.call("GET", workspacePath(h.ws.a, "/spaces"));
      expect(result.status).toBe(401);
    });
  });
});
