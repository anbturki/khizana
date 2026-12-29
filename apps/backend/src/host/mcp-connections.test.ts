import { describe, expect, test } from "bun:test";
import { apikey } from "@khizana/db";
import { mcpConnection } from "@khizana/db/host";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { PLATFORM_TOOL_NAMES } from "../modules/mcp/adapters/tools/platform-tools";
import { type McpHarness, modernCall, withMcp } from "../modules/mcp/testing/mcp-harness";
import { workspacePath } from "./testing/host-harness";

const apps = [createFixtureMiniApp()];

const connectionView = z
  .object({
    id: z.uuid(),
    name: z.string(),
    scopes: z.array(z.string()),
    miniApps: z.array(z.string()).nullable(),
    createdAt: z.iso.datetime(),
  })
  .strict();
const created = z.object({ connection: connectionView, key: z.string() }).strict();
const listed = z.object({
  items: z.array(
    connectionView.extend({ kind: z.string(), lastUsedAt: z.iso.datetime().optional() }).strict(),
  ),
});

const connections = (ws: string, rest = "") => workspacePath(ws, `/mcp-connections${rest}`);

function create(h: McpHarness, as: string, body: object, ws?: string) {
  return h.callMcpHost("POST", connections(ws ?? h.ws.a), { as, body });
}

describe("connected agents", () => {
  test("create returns the key once and is audited; list never shows it", async () => {
    await withMcp({ apps }, async (h) => {
      const answer = await create(h, h.users.editor, { name: "Claude Code", scopes: ["read"] });
      expect(answer.status).toBe(201);
      expect(answer.headers.get("cache-control")).toBe("no-store");
      const body = created.parse(answer.body);
      expect(body.key.startsWith("khizana_")).toBe(true);
      expect(body.connection).toMatchObject({
        name: "Claude Code",
        scopes: ["read"],
        miniApps: null,
      });

      const all = await h.callMcpHost("GET", connections(h.ws.a), { as: h.users.editor });
      expect(JSON.stringify(all.body)).not.toContain(body.key);
      expect(listed.parse(all.body).items.map((item) => item.id)).toEqual([body.connection.id]);

      const [row] = await h.db.select().from(apikey).where(eq(apikey.key, body.key));
      expect(row).toBeUndefined();
      expect(h.audit.events.at(-1)).toMatchObject({
        action: "mcp.token.created",
        workspaceId: h.ws.a,
        target: { kind: "mcp_connection", id: body.connection.id },
        result: "success",
        summary: { scopes: ["read"], miniApps: null },
      });
    });
  });

  test("the list shows when a connection was last used", async () => {
    await withMcp({ apps }, async (h) => {
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const before = listed.parse(
        (await h.callMcpHost("GET", connections(h.ws.a), { as: h.users.editor })).body,
      );
      expect(before.items[0]?.lastUsedAt).toBeUndefined();
      await h.post(key, modernCall(PLATFORM_TOOL_NAMES.whoami));
      const after = listed.parse(
        (await h.callMcpHost("GET", connections(h.ws.a), { as: h.users.editor })).body,
      );
      expect(after.items[0]?.lastUsedAt).toBeDefined();
    });
  });

  test("a member sees and revokes only their own connections", async () => {
    await withMcp({ apps }, async (h) => {
      const mine = await h.connect(h.ws.a, h.users.editor);
      const theirs = await h.connect(h.ws.a, h.users.viewer);

      const listedMine = await h.callMcpHost("GET", connections(h.ws.a), { as: h.users.editor });
      expect(listed.parse(listedMine.body).items.map((item) => item.id)).toEqual([mine.id]);

      const other = await h.callMcpHost("DELETE", connections(h.ws.a, `/${theirs.id}`), {
        as: h.users.editor,
      });
      expect(other.status).toBe(404);
      const own = await h.callMcpHost("DELETE", connections(h.ws.a, `/${mine.id}`), {
        as: h.users.editor,
      });
      expect(own.status).toBe(204);
      expect(h.audit.events.at(-1)).toMatchObject({
        action: "mcp.token.revoked",
        target: { kind: "mcp_connection", id: mine.id },
        result: "success",
      });

      const again = await h.callMcpHost("DELETE", connections(h.ws.a, `/${mine.id}`), {
        as: h.users.editor,
      });
      expect(again.status).toBe(404);
      const [key] = await h.db
        .select({ enabled: apikey.enabled })
        .from(mcpConnection)
        .innerJoin(apikey, eq(apikey.id, mcpConnection.apiKeyId))
        .where(eq(mcpConnection.id, mine.id));
      expect(key?.enabled).toBe(false);
    });
  });

  test("a stranger to the workspace gets 404; a signed-out caller 401", async () => {
    await withMcp({ apps }, async (h) => {
      const body = { name: "agent", scopes: ["read"] };
      expect((await create(h, h.users.outsider, body)).status).toBe(404);
      expect((await create(h, h.users.outsider, body, h.ws.b)).status).toBe(201);
      expect((await h.callMcpHost("GET", connections(h.ws.a))).status).toBe(401);
    });
  });

  test("bad input is 422: no scope, an unknown scope or app, a long name", async () => {
    await withMcp({ apps }, async (h) => {
      const invalid = [
        { name: "agent", scopes: [] },
        { name: "agent", scopes: ["admin"] },
        { name: "agent", scopes: ["read", "read"] },
        { name: "agent", scopes: ["read"], miniApps: ["no-such-app"] },
        { name: "x".repeat(33), scopes: ["read"] },
      ];
      for (const body of invalid) expect((await create(h, h.users.editor, body)).status).toBe(422);
      const valid = { name: "x".repeat(32), scopes: ["read"], miniApps: ["fixture"] };
      expect((await create(h, h.users.editor, valid)).status).toBe(201);
    });
  });

  test("a revoke of an id that is not a connection id is 422, not a server error", async () => {
    await withMcp({ apps }, async (h) => {
      const answer = await h.callMcpHost("DELETE", connections(h.ws.a, "/not-a-uuid"), {
        as: h.users.editor,
      });
      expect(answer.status).toBe(422);
    });
  });
});
