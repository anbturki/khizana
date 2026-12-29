import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import type { HostPermission } from "@khizana/host-sdk";
import { createFixtureMiniApp, PROBE_KIND } from "@khizana/mini-app-fixture";
import { formatRef } from "@khizana/shared/host";
import { z } from "zod";
import {
  type HostHarness,
  type HttpResult,
  install,
  issuePaths,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const A = "fixture";
const B = "fixture-b";
const apps = [createFixtureMiniApp(), createFixtureMiniApp({ id: B, pingCommand: "ping_b" })];
const WRITER_GRANT: readonly HostPermission[] = [
  "references.read",
  "references.write",
  "search.write",
];

const probe = (app: string, id: string) => ({ app, kind: PROBE_KIND, id });
const uri = (app: string, id: string) => formatRef(probe(app, id));

const listSchema = z.object({
  data: z.array(
    z.object({
      link: z.object({ id: z.string(), kind: z.string(), origin: z.string() }),
      far: z.object({
        uri: z.string(),
        state: z.string(),
        card: z.object({ title: z.string() }).nullable(),
      }),
    }),
  ),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});
const linkSchema = z.object({ id: z.string() });

async function setup(h: HostHarness): Promise<void> {
  await install(h, h.ws.a, A, { grant: WRITER_GRANT });
  await install(h, h.ws.a, B, { grant: WRITER_GRANT });
}

function mention(h: HostHarness, id: string, targets: readonly string[]): Promise<HttpResult> {
  return h.call("POST", workspacePath(h.ws.a, `/apps/${A}/probes/${id}/mentions`), {
    as: h.users.editor,
    body: { targets },
  });
}

function listLinks(h: HostHarness, as: string, query: Record<string, string>) {
  const search = new URLSearchParams(query);
  return h.call("GET", workspacePath(h.ws.a, `/links?${search}`), { as });
}

function createLink(h: HostHarness, body: unknown, as?: string): Promise<HttpResult> {
  return h.call("POST", workspacePath(h.ws.a, "/links"), { as: as ?? h.users.editor, body });
}

describe("cross-app references", () => {
  test("app A mentions app B: the diff is audited once and backlinks resolve", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const targets = [uri(B, "granted-2"), uri(B, "forbidden-3"), uri(A, "granted-1")];
      const first = await mention(h, "granted-1", targets);
      expect(first).toMatchObject({ status: 200, body: { added: 1, removed: 0 } });
      const synced = h.audit.events.filter((event) => event.action === "link.mentions_synced");
      expect(synced).toHaveLength(1);
      expect(synced[0]).toMatchObject({
        app: A,
        target: { kind: PROBE_KIND, id: "granted-1" },
        summary: { added: [uri(B, "granted-2")], removed: [], updated: [] },
      });

      const again = await mention(h, "granted-1", targets);
      expect(again.body).toEqual({ added: 0, removed: 0 });
      expect(
        h.audit.events.filter((event) => event.action === "link.mentions_synced"),
      ).toHaveLength(1);

      const backlinks = await listLinks(h, h.users.viewer, {
        anchor: uri(B, "granted-2"),
        direction: "incoming",
      });
      expect(backlinks.status).toBe(200);
      const page = listSchema.parse(backlinks.body);
      expect(page.data.map((entry) => [entry.far.uri, entry.far.state, entry.link.origin])).toEqual(
        [[uri(A, "granted-1"), "available", "mention"]],
      );
      expect(page.data[0]?.far.card?.title).toBe("Probe granted-1");
    });
  });

  test("resolve returns live cards and unavailable for anything the viewer cannot open", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const response = await h.call("POST", workspacePath(h.ws.a, "/refs/resolve"), {
        as: h.users.viewer,
        body: { refs: [uri(B, "granted-2"), uri(B, "forbidden-3"), "khizana:nothing/x/y"] },
      });
      expect(response).toMatchObject({
        status: 200,
        body: {
          data: [
            { state: "available", card: { title: "Probe granted-2" } },
            { state: "unavailable", card: null },
            { state: "unavailable", card: null },
          ],
        },
      });
    });
  });

  test("a tombstoned target shows as deleted, and live again after a restore", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      await mention(h, "granted-1", [uri(B, "granted-2")]);
      const forgotten = await h.call(
        "DELETE",
        workspacePath(h.ws.a, `/apps/${B}/probes/granted-2`),
        {
          as: h.users.editor,
          body: { confirm: true },
        },
      );
      expect(forgotten).toMatchObject({ status: 200, body: { tombstoned: 1, unindexed: true } });
      expect(h.audit.events.map((event) => event.action)).toContain("link.target_tombstoned");

      const outgoing = await listLinks(h, h.users.viewer, {
        anchor: uri(A, "granted-1"),
        direction: "outgoing",
      });
      const far = listSchema.parse(outgoing.body).data.map((entry) => entry.far);
      expect(far).toEqual([{ ...far[0], uri: uri(B, "granted-2"), state: "deleted", card: null }]);

      const restored = await h
        .host()
        .useCases.references.tombstoneTarget(h.ctx(h.ws.a, h.users.editor), B, {
          target: { kind: PROBE_KIND, id: "granted-2" },
          state: "live",
        });
      expect(restored).toBe(1);
      const live = await listLinks(h, h.users.viewer, {
        anchor: uri(A, "granted-1"),
        direction: "outgoing",
      });
      expect(listSchema.parse(live.body).data[0]?.far.state).toBe("available");
    });
  });

  test("a far end in an app the viewer cannot open is unavailable; its backlinks are 404", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      await mention(h, "granted-1", [uri(B, "granted-2")]);
      await h.call("PATCH", workspacePath(h.ws.a, `/installations/${B}`), {
        as: h.users.owner,
        body: { audience: "owners_only" },
      });

      const outgoing = await listLinks(h, h.users.editor, {
        anchor: uri(A, "granted-1"),
        direction: "outgoing",
      });
      expect(listSchema.parse(outgoing.body).data.map((entry) => entry.far)).toEqual([
        { uri: uri(B, "granted-2"), state: "unavailable", card: null },
      ]);
      const incoming = await listLinks(h, h.users.editor, {
        anchor: uri(B, "granted-2"),
        direction: "incoming",
      });
      expect(incoming.status).toBe(404);

      const ownerView = await listLinks(h, h.users.owner, {
        anchor: uri(A, "granted-1"),
        direction: "outgoing",
      });
      expect(listSchema.parse(ownerView.body).data[0]?.far.state).toBe("available");
    });
  });

  test("backlinks from a source the viewer may not open are omitted", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      await mention(h, "granted-1", [uri(B, "granted-2")]);
      await mention(h, "forbidden-9", [uri(B, "granted-2")]);
      const incoming = await listLinks(h, h.users.viewer, {
        anchor: uri(B, "granted-2"),
        direction: "incoming",
      });
      const farUris = listSchema.parse(incoming.body).data.map((entry) => entry.far.uri);
      expect(farUris).toEqual([uri(A, "granted-1")]);
    });
  });
});

describe("manual links", () => {
  test("create is idempotent and audited once", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const body = { from: uri(A, "granted-1"), to: uri(B, "granted-2"), kind: "related" };
      const created = await createLink(h, body);
      expect(created.status).toBe(201);
      const existing = await createLink(h, body);
      expect(existing.status).toBe(200);
      expect(linkSchema.parse(existing.body).id).toBe(linkSchema.parse(created.body).id);
      const createdRows = h.audit.events.filter((event) => event.action === "link.created");
      expect(createdRows).toHaveLength(1);
      expect(createdRows[0]?.target).toEqual({
        kind: "link",
        id: linkSchema.parse(created.body).id,
      });

      const fromB = await listLinks(h, h.users.viewer, {
        anchor: uri(B, "granted-2"),
        direction: "outgoing",
      });
      expect(listSchema.parse(fromB.body).data.map((entry) => entry.far.uri)).toEqual([
        uri(A, "granted-1"),
      ]);
    });
  });

  test.each([
    ["an unknown kind", { kind: "fixture.nothing" }, "kind"],
    ["a content kind", { kind: "mentions" }, "kind"],
    ["a self link", { to: uri(A, "granted-1") }, "to"],
    ["an app kind outside its selectors", { kind: "fixture.pairs" }, "to"],
    [
      "a version on an app without versions",
      { to: `${uri(B, "granted-2")}?version=2` },
      "to.version",
    ],
  ])("rejects %s with 422", async (_rule, override, path) => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const body = {
        from: uri(A, "granted-1"),
        to: uri(B, "granted-2"),
        kind: "related",
        ...override,
      };
      const response = await createLink(h, body);
      expect(response.status).toBe(422);
      expect(issuePaths(response)).toEqual([path]);
    });
  });

  test("a target the caller may not open is 404; a viewer may not link at all", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const forbidden = await createLink(h, {
        from: uri(A, "granted-1"),
        to: uri(B, "forbidden-2"),
        kind: "related",
      });
      expect(forbidden.status).toBe(404);
      const viewer = await createLink(
        h,
        { from: uri(A, "granted-1"), to: uri(B, "granted-2"), kind: "related" },
        h.users.viewer,
      );
      expect(viewer.status).toBe(403);
    });
  });

  test("parent refuses a loop and a second parent, and rolls back both", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const parent = (from: string, to: string) =>
        createLink(h, { from: uri(A, from), to: uri(A, to), kind: "parent" });
      expect((await parent("granted-1", "granted-2")).status).toBe(201);
      expect((await parent("granted-2", "granted-1")).status).toBe(409);
      expect((await parent("granted-1", "granted-3")).status).toBe(409);

      const outgoing = await listLinks(h, h.users.viewer, {
        anchor: uri(A, "granted-1"),
        direction: "outgoing",
      });
      expect(listSchema.parse(outgoing.body).data.map((entry) => entry.far.uri)).toEqual([
        uri(A, "granted-2"),
      ]);
      const failures = h.audit.events.filter((event) => event.result === "failure");
      expect(failures.map((event) => event.reason)).toEqual(["conflict", "conflict"]);
    });
  });

  test("delete removes a manual link once; a mention is changed through its content", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const created = await createLink(h, {
        from: uri(A, "granted-1"),
        to: uri(B, "granted-2"),
        kind: "blocks",
      });
      const { id } = linkSchema.parse(created.body);
      const path = workspacePath(h.ws.a, `/links/${id}`);
      expect((await h.call("DELETE", path, { as: h.users.editor })).status).toBe(204);
      expect(h.audit.events.at(-1)).toMatchObject({ action: "link.deleted", target: { id } });
      expect((await h.call("DELETE", path, { as: h.users.editor })).status).toBe(404);

      await mention(h, "granted-1", [uri(B, "granted-3")]);
      const listed = await listLinks(h, h.users.editor, {
        anchor: uri(A, "granted-1"),
        direction: "outgoing",
      });
      const mentionId = listSchema.parse(listed.body).data[0]?.link.id;
      const response = await h.call("DELETE", workspacePath(h.ws.a, `/links/${mentionId}`), {
        as: h.users.editor,
      });
      expect(response.status).toBe(409);
    });
  });

  test("the kind filter takes one value or several", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      await createLink(h, { from: uri(A, "granted-1"), to: uri(B, "granted-2"), kind: "blocks" });
      await createLink(h, { from: uri(A, "granted-1"), to: uri(B, "granted-3"), kind: "related" });
      const anchor = encodeURIComponent(uri(A, "granted-1"));
      const list = (kinds: string) =>
        h.call("GET", workspacePath(h.ws.a, `/links?anchor=${anchor}&direction=outgoing${kinds}`), {
          as: h.users.viewer,
        });
      const kindsOf = (result: HttpResult) =>
        listSchema
          .parse(result.body)
          .data.map((entry) => entry.link.kind)
          .sort();
      expect(kindsOf(await list("&kind=blocks"))).toEqual(["blocks"]);
      expect(kindsOf(await list("&kind=blocks&kind=related"))).toEqual(["blocks", "related"]);
      expect((await list("&kind=nope")).status).toBe(422);
    });
  });

  // Inside the test's one transaction every row shares created_at, so the id breaks the tie.
  test("links page by an opaque cursor", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      for (const to of ["granted-2", "granted-3", "granted-4"]) {
        await createLink(h, { from: uri(A, "granted-1"), to: uri(B, to), kind: "blocks" });
      }
      const query = { anchor: uri(A, "granted-1"), direction: "outgoing", limit: "2" };
      const first = listSchema.parse((await listLinks(h, h.users.viewer, query)).body);
      expect(first.data).toHaveLength(2);
      expect(first.hasMore).toBe(true);
      const cursor = first.nextCursor ?? "";
      const second = listSchema.parse(
        (await listLinks(h, h.users.viewer, { ...query, cursor })).body,
      );
      expect(second.data).toHaveLength(1);
      expect(second.hasMore).toBe(false);
      const seen = [...first.data, ...second.data].map((entry) => entry.far.uri).sort();
      expect(seen).toEqual([uri(B, "granted-2"), uri(B, "granted-3"), uri(B, "granted-4")]);
      expect(cursor).not.toContain("granted");
    });
  });
});

describe("matching and reading", () => {
  test("a pasted host path or a reference matches; anything else does not", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const match = (input: string) =>
        h.call("POST", workspacePath(h.ws.a, "/refs/match"), {
          as: h.users.viewer,
          body: { input },
        });
      expect((await match(`/apps/${B}/probes/granted-7`)).body).toEqual({
        ref: probe(B, "granted-7"),
      });
      expect((await match(uri(A, "x"))).body).toEqual({ ref: probe(A, "x") });
      expect((await match("https://example.com/somewhere")).body).toEqual({ ref: null });
    });
  });

  test("readReference embeds what the viewer may open and is NotFound otherwise", async () => {
    await withHost({ apps }, async (h) => {
      await setup(h);
      const { references } = h.host().useCases;
      const ctx = h.ctx(h.ws.a, h.users.viewer);
      const content = await references.readReference(ctx, { uri: uri(B, "granted-2") });
      expect(content).toMatchObject({
        card: { title: "Probe granted-2" },
        blocks: [{ type: "paragraph", text: "Probe granted-2" }],
      });
      const attempt = references.readReference(ctx, { uri: uri(B, "forbidden-2") });
      await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
