import { describe, expect, test } from "bun:test";
import { apikey } from "@khizana/db";
import { mcpConnection } from "@khizana/db/host";
import type { HostPermission } from "@khizana/host-sdk";
import { createFixtureMiniApp, PROBE_KIND } from "@khizana/mini-app-fixture";
import { formatRef } from "@khizana/shared/host";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { CONNECTION_TOOL_NAMES } from "../modules/mcp/adapters/tools/connection-tools";
import { INSTALLATION_TOOL_NAMES } from "../modules/mcp/adapters/tools/installation-tools";
import { NOTIFICATION_TOOL_NAMES } from "../modules/mcp/adapters/tools/notification-tools";
import { PLATFORM_TOOL_NAMES } from "../modules/mcp/adapters/tools/platform-tools";
import { PUSH_TOOL_NAMES } from "../modules/mcp/adapters/tools/push-tools";
import { REMINDER_TOOL_NAMES } from "../modules/mcp/adapters/tools/reminder-tools";
import { REVIEW_TOOL_NAMES } from "../modules/mcp/adapters/tools/review-tools";
import { WIDGET_TOOL_NAMES } from "../modules/mcp/adapters/tools/widget-tools";
import { MASKED_TOOL_ERROR, MCP_FAILURE_REASONS } from "../modules/mcp/core/gateway";
import { type McpHarness, modernCall, withMcp } from "../modules/mcp/testing/mcp-harness";
import { callTool, errorOf, listTools, toolNames } from "../modules/mcp/testing/wire-schemas";
import { type AppFactory, install, workspacePath } from "./testing/host-harness";

const A = "fixture";
const B = "fixture-b";
const WRITER_GRANT: readonly HostPermission[] = [
  "references.read",
  "references.write",
  "search.write",
];
const PING_A = "fixture_ping_host";
const INDEX_A = "fixture_index_probe";
const FORGET_A = "fixture_forget_probe";
const PING_B = "fixtureb_ping_host";
const SECRET = "postgres://app:hunter2@db.internal/app";

// The member's own inbox, settings, menu, connections and home: the use cases admit every member.
const VIEWER_WRITES = [
  CONNECTION_TOOL_NAMES.revoke,
  INSTALLATION_TOOL_NAMES.setVisibility,
  NOTIFICATION_TOOL_NAMES.markRead,
  NOTIFICATION_TOOL_NAMES.setSetting,
  PUSH_TOOL_NAMES.revoke,
  REMINDER_TOOL_NAMES.set,
  REMINDER_TOOL_NAMES.markDone,
  REMINDER_TOOL_NAMES.setTimeZone,
  REVIEW_TOOL_NAMES.record,
  REVIEW_TOOL_NAMES.forget,
  REVIEW_TOOL_NAMES.reset,
  WIDGET_TOOL_NAMES.add,
  WIDGET_TOOL_NAMES.move,
  WIDGET_TOOL_NAMES.remove,
  WIDGET_TOOL_NAMES.reset,
].sort();

const apps = [createFixtureMiniApp(), createFixtureMiniApp({ id: B, pingCommand: "ping_b" })];

// The fixture app whose ping throws an internal error carrying a secret.
const failingApp: AppFactory = (infra) => {
  const app = createFixtureMiniApp()(infra);
  const operations = app.operations.map((operation) => {
    if (operation.spec.id !== "ping_host") return operation;
    return {
      ...operation,
      async handle() {
        throw new Error(`connection refused: ${SECRET}`);
      },
    };
  });
  return { ...app, operations };
};

const uri = (app: string, id: string) => formatRef({ app, kind: PROBE_KIND, id });
const installation = (ws: string, app: string, rest = "") =>
  workspacePath(ws, `/installations/${app}${rest}`);

const whoamiOutput = z.object({ role: z.string(), workspaceId: z.string() });
const activityPage = z.object({
  items: z.array(
    z.object({
      action: z.string(),
      actor: z.object({ kind: z.string(), id: z.string() }),
      target: z.object({ kind: z.string(), id: z.string() }).nullable(),
    }),
  ),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});
const linkPage = z.object({
  items: z.array(z.object({ linkId: z.string(), far: z.object({ uri: z.string() }) })),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});

async function setup(h: McpHarness): Promise<void> {
  await install(h, h.ws.a, A, { grant: WRITER_GRANT });
  await install(h, h.ws.a, B, { grant: WRITER_GRANT });
}

function toolCalls(h: McpHarness) {
  return h.audit.events.filter((event) => event.action === "mcp.tool.called");
}

describe("the tool list is built per request", () => {
  test("a disabled app contributes no tools; enabling it brings them back", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      expect(await toolNames(h, key)).toContain(PING_A);

      const disabled = await h.call("POST", installation(h.ws.a, A, "/disable"), {
        as: h.users.owner,
      });
      expect(disabled.status).toBe(200);
      const names = await toolNames(h, key);
      expect(names.filter((name) => name.startsWith("fixture_"))).toEqual([]);
      expect(names).toContain(PING_B);
      expect((await h.post(key, modernCall(PING_A))).status).toBe(400);

      await h.call("POST", installation(h.ws.a, A, "/enable"), { as: h.users.owner });
      expect(await toolNames(h, key)).toContain(PING_A);
    });
  });

  test("a hidden app's tools leave the list, while the app stays open over HTTP", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      await h.call("PUT", installation(h.ws.a, A, "/choice"), {
        as: h.users.editor,
        body: { choice: "hidden" },
      });
      const names = await toolNames(h, key);
      expect(names).not.toContain(PING_A);
      expect(names).toContain(PING_B);
    });
  });

  test("a read-only connection has no write tools; a read-write one has them", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const readOnly = await h.connect(h.ws.a, h.users.editor, { scopes: ["read"] });
      const readWrite = await h.connect(h.ws.a, h.users.editor, { scopes: ["read", "write"] });

      const reads = await listTools(h, readOnly.key);
      expect(reads.every((tool) => tool.annotations.readOnlyHint)).toBe(true);
      expect(reads.map((tool) => tool.name)).not.toContain(PLATFORM_TOOL_NAMES.createLink);

      const all = await toolNames(h, readWrite.key);
      expect(all).toContain(PLATFORM_TOOL_NAMES.createLink);
      expect(all).toContain(INDEX_A);
    });
  });

  test("a viewer's write-scoped key lists only the writes viewers make over HTTP too", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const viewer = await h.connect(h.ws.a, h.users.viewer, { scopes: ["read", "write"] });
      const editor = await h.connect(h.ws.a, h.users.editor, { scopes: ["read", "write"] });
      const body = { from: uri(A, "granted-1"), to: uri(B, "granted-2"), kind: "related" };

      const viewerTools = await listTools(h, viewer.key);
      const viewerWrites = viewerTools.filter((tool) => !tool.annotations.readOnlyHint);
      expect(viewerWrites.map((tool) => tool.name).sort()).toEqual(VIEWER_WRITES);
      const refused = await h.post(viewer.key, modernCall(PLATFORM_TOOL_NAMES.createLink, body));
      expect(refused.status).toBe(400);
      expect(errorOf(refused)).toMatchObject({ code: -32602 });

      const created = await callTool(h, editor.key, PLATFORM_TOOL_NAMES.createLink, body);
      expect(created.isError).toBe(false);
    });
  });

  test("a connection scoped to one app sees that app's tools only", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const scoped = await h.connect(h.ws.a, h.users.editor, { miniApps: [A] });
      const unscoped = await h.connect(h.ws.a, h.users.editor);

      const names = await toolNames(h, scoped.key);
      expect(names).toContain(PING_A);
      expect(names).not.toContain(PING_B);
      expect(await toolNames(h, unscoped.key)).toContain(PING_B);
    });
  });

  test("platform tools come first, and the order holds across requests", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const first = await toolNames(h, key);
      expect(first.slice(0, Object.keys(PLATFORM_TOOL_NAMES).length)).toEqual(
        Object.values(PLATFORM_TOOL_NAMES),
      );
      expect(await toolNames(h, key)).toEqual(first);
    });
  });

  test("a destructive operation carries the destructive annotation and needs confirm: true", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const forget = (await listTools(h, key)).find((tool) => tool.name === FORGET_A);
      expect(forget?.annotations).toMatchObject({ destructiveHint: true, readOnlyHint: false });

      const unconfirmed = await callTool(h, key, FORGET_A, { probeId: "granted-1" });
      expect(unconfirmed.isError).toBe(true);
      expect(unconfirmed.content[0]?.text).toContain("confirm");
      const confirmed = await callTool(h, key, FORGET_A, { probeId: "granted-1", confirm: true });
      expect(confirmed.isError).toBe(false);
    });
  });
});

describe("a key is bound to one workspace", () => {
  test("a key for workspace B sees only B's apps and none of A's links", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const inA = await h.connect(h.ws.a, h.users.editor);
      const inB = await h.connect(h.ws.b, h.users.outsider);
      const link = { from: uri(A, "granted-1"), to: uri(B, "granted-2"), kind: "related" };
      expect((await callTool(h, inA.key, PLATFORM_TOOL_NAMES.createLink, link)).isError).toBe(
        false,
      );
      const query = { anchor: uri(A, "granted-1"), direction: "outgoing" };

      const fromA = await callTool(h, inA.key, PLATFORM_TOOL_NAMES.listLinks, query);
      expect(linkPage.parse(fromA.structuredContent).items).toHaveLength(1);
      expect(await toolNames(h, inB.key)).not.toContain(PING_A);
      const fromB = await callTool(h, inB.key, PLATFORM_TOOL_NAMES.listLinks, query);
      expect(fromB.isError).toBe(true);
      expect(fromB.content[0]?.text).not.toContain("granted");
      expect((await h.post(inB.key, modernCall(PING_A))).status).toBe(400);
    });
  });

  test("a workspace id smuggled into the arguments is refused", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const smuggled = await callTool(h, key, PLATFORM_TOOL_NAMES.whoami, {
        workspaceId: h.ws.b,
      });
      expect(smuggled.isError).toBe(true);
      const plain = await callTool(h, key, PLATFORM_TOOL_NAMES.whoami);
      expect(whoamiOutput.parse(plain.structuredContent).workspaceId).toBe(h.ws.a);
    });
  });

  test("a member removed from the workspace is refused like an unknown key", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      expect((await callTool(h, key, PLATFORM_TOOL_NAMES.whoami)).isError).toBe(false);

      h.membership.remove(h.ws.a, h.users.editor);
      const refused = await h.post(key, modernCall(PLATFORM_TOOL_NAMES.whoami));
      const unknown = await h.post("khizana_unknown", modernCall(PLATFORM_TOOL_NAMES.whoami));
      expect(refused.status).toBe(401);
      expect(refused.body).toEqual(unknown.body);
    });
  });

  test("a revoked connection and an expired key are refused", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const revoked = await h.connect(h.ws.a, h.users.editor);
      const expiring = await h.connect(h.ws.a, h.users.editor);
      expect((await h.post(revoked.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(200);

      const path = workspacePath(h.ws.a, `/mcp-connections/${revoked.id}`);
      expect((await h.callMcpHost("DELETE", path, { as: h.users.editor })).status).toBe(204);
      expect((await h.post(revoked.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(401);
      expect((await h.post(expiring.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(200);

      // A member may re-enable their own key through better-auth's update route: the row still refuses.
      const [row] = await h.db
        .select({ apiKeyId: mcpConnection.apiKeyId })
        .from(mcpConnection)
        .where(eq(mcpConnection.id, revoked.id));
      await h.db
        .update(apikey)
        .set({ enabled: true })
        .where(eq(apikey.id, row?.apiKeyId ?? ""));
      expect((await h.post(revoked.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(401);

      const ninetyOneDays = 91 * 86_400_000;
      h.advance(ninetyOneDays);
      expect((await h.post(expiring.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(401);
    });
  });
});

describe("every call is audited", () => {
  test("a call writes mcp.tool.called with the tool, the result and the targets", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { id, key } = await h.connect(h.ws.a, h.users.editor);
      const refs = [uri(A, "granted-1"), uri(B, "granted-2")];
      expect((await callTool(h, key, PLATFORM_TOOL_NAMES.resolveRefs, { refs })).isError).toBe(
        false,
      );

      const [called] = toolCalls(h);
      expect(called).toMatchObject({
        workspaceId: h.ws.a,
        actor: { kind: "mcp_client", id, userId: h.users.editor },
        app: "platform",
        target: { kind: "mcp_tool", id: PLATFORM_TOOL_NAMES.resolveRefs },
        result: "success",
        reason: null,
        source: "mcp",
        summary: { connectionId: id, targets: refs },
      });
    });
  });

  test("a failed call, an invalid input and an unknown tool each leave a failure row", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      await callTool(h, key, PLATFORM_TOOL_NAMES.search, { query: "" });
      await h.post(key, modernCall("platform_nothing"));
      await callTool(h, key, PLATFORM_TOOL_NAMES.listLinks, {
        anchor: uri(A, "missing-1"),
        direction: "outgoing",
      });

      const outcomes = toolCalls(h).map((event) => [event.target?.id, event.result, event.reason]);
      expect(outcomes).toEqual([
        [PLATFORM_TOOL_NAMES.search, "failure", "unprocessable"],
        ["platform_nothing", "failure", MCP_FAILURE_REASONS.unknownTool],
        [PLATFORM_TOOL_NAMES.listLinks, "failure", "not_found"],
      ]);
    });
  });

  test("an app tool call is audited under the app, besides the app's own row", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const indexed = await callTool(h, key, INDEX_A, { probeId: "granted-9", title: "Nine" });
      expect(indexed.isError).toBe(false);
      expect(indexed.content.map((block) => block.type)).toEqual(["text", "resource_link"]);

      expect(toolCalls(h)).toEqual([
        expect.objectContaining({
          app: A,
          target: { kind: "mcp_tool", id: INDEX_A },
          result: "success",
          summary: expect.objectContaining({ targets: [uri(A, "granted-9")] }),
        }),
      ]);
      const appRow = h.audit.events.find((event) => event.action === "fixture.probe.indexed");
      expect(appRow).toMatchObject({ source: "mcp", actor: { kind: "mcp_client" } });
    });
  });
});

describe("results are bounded and safe", () => {
  test("links come one page at a time, and nextCursor reads the rest", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      for (const to of ["granted-2", "granted-3", "granted-4"]) {
        const link = { from: uri(A, "granted-1"), to: uri(B, to), kind: "blocks" };
        await callTool(h, key, PLATFORM_TOOL_NAMES.createLink, link);
      }
      const query = { anchor: uri(A, "granted-1"), direction: "outgoing", limit: 2 };

      const first = linkPage.parse(
        (await callTool(h, key, PLATFORM_TOOL_NAMES.listLinks, query)).structuredContent,
      );
      expect(first.items).toHaveLength(2);
      expect(first.hasMore).toBe(true);
      const cursor = first.nextCursor ?? "";
      const second = linkPage.parse(
        (await callTool(h, key, PLATFORM_TOOL_NAMES.listLinks, { ...query, cursor }))
          .structuredContent,
      );
      expect(second.items).toHaveLength(1);
      expect(second.hasMore).toBe(false);
      const seen = [...first.items, ...second.items].map((item) => item.far.uri).sort();
      expect(seen).toEqual([uri(B, "granted-2"), uri(B, "granted-3"), uri(B, "granted-4")]);
    });
  });

  test("a page larger than the cap is refused, and the cap itself passes", async () => {
    await withMcp({ apps, limits: { linksMaxPageSize: 5, searchMaxHits: 3 } }, async (h) => {
      await setup(h);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const anchor = { anchor: uri(A, "granted-1"), direction: "outgoing" };
      const over = await callTool(h, key, PLATFORM_TOOL_NAMES.listLinks, { ...anchor, limit: 6 });
      const at = await callTool(h, key, PLATFORM_TOOL_NAMES.listLinks, { ...anchor, limit: 5 });
      expect(over.isError).toBe(true);
      expect(at.isError).toBe(false);
      const search = await callTool(h, key, PLATFORM_TOOL_NAMES.search, { query: "x", limit: 4 });
      expect(search.isError).toBe(true);
    });
  });

  test("an internal error is masked and never returns its message", async () => {
    await withMcp({ apps: [failingApp] }, async (h) => {
      await install(h, h.ws.a, A);
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const failed = await h.post(key, modernCall(PING_A));
      expect(JSON.stringify(failed.body)).not.toContain("hunter2");
      const result = await callTool(h, key, PING_A);
      expect(result).toEqual({
        content: [{ type: "text", text: MASKED_TOOL_ERROR }],
        isError: true,
      });
      expect(toolCalls(h).at(-1)).toMatchObject({ result: "failure", reason: "internal" });
      const whoami = await callTool(h, key, PLATFORM_TOOL_NAMES.whoami);
      expect(whoami.isError).toBe(false);
    });
  });
});

describe("recent activity", () => {
  test("a read-only viewer key pages through its workspace's activity; workspace B sees none of it", async () => {
    await withMcp({ apps, realAudit: true }, async (h) => {
      const viewer = await h.connect(h.ws.a, h.users.viewer, { scopes: ["read"] });
      const inB = await h.connect(h.ws.b, h.users.outsider, { scopes: ["read"] });
      h.advance(1_000);
      expect((await callTool(h, viewer.key, PLATFORM_TOOL_NAMES.whoami)).isError).toBe(false);

      const recent = PLATFORM_TOOL_NAMES.recentActions;
      const first = await callTool(h, viewer.key, recent, { limit: 1 });
      const newest = activityPage.parse(first.structuredContent);
      expect(newest.items).toEqual([
        {
          action: "mcp.tool.called",
          actor: { kind: "mcp_client", id: viewer.id },
          target: { kind: "mcp_tool", id: PLATFORM_TOOL_NAMES.whoami },
        },
      ]);
      expect(newest.hasMore).toBe(true);
      const cursor = newest.nextCursor ?? "";
      const older = activityPage.parse(
        (await callTool(h, viewer.key, recent, { limit: 1, cursor })).structuredContent,
      );
      expect(older.items.map((item) => item.action)).toEqual(["mcp.token.created"]);
      expect(older.hasMore).toBe(false);

      const fromB = activityPage.parse((await callTool(h, inB.key, recent)).structuredContent);
      expect(fromB.items.map((item) => item.target?.id)).toEqual([inB.id]);
    });
  });
});
