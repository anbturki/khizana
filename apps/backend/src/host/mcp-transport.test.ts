import { describe, expect, test } from "bun:test";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { PLATFORM_TOOL_NAMES } from "../modules/mcp/adapters/tools/platform-tools";
import {
  ALLOWED_ORIGIN,
  legacy,
  type McpHarness,
  MODERN_VERSION,
  modern,
  modernCall,
  withMcp,
} from "../modules/mcp/testing/mcp-harness";
import {
  callResult,
  errorOf,
  resultOf,
  rpcFailure,
  toolList,
} from "../modules/mcp/testing/wire-schemas";
import { install } from "./testing/host-harness";

const apps = [createFixtureMiniApp()];
const WHOAMI = PLATFORM_TOOL_NAMES.whoami;
const LEGACY_LATEST = "2025-11-25";

async function connected(h: McpHarness): Promise<string> {
  await install(h, h.ws.a, "fixture");
  return (await h.connect(h.ws.a, h.users.editor)).key;
}

describe("credentials, origin and method", () => {
  test("no key, a malformed, an unbound or a revoked key get one 401; a connected key passes", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const unbound = await h.issueUnboundKey(h.users.editor);
      const revoked = await h.connect(h.ws.a, h.users.editor);
      await h.callMcpHost("DELETE", `/api/workspaces/${h.ws.a}/mcp-connections/${revoked.id}`, {
        as: h.users.editor,
      });

      const answers = [
        await h.post(null, modern("tools/list")),
        await h.post("khizana_not-a-key", modern("tools/list")),
        await h.post(unbound, modern("tools/list")),
        await h.post(revoked.key, modern("tools/list")),
      ];
      for (const answer of answers) {
        expect(answer.status).toBe(401);
        expect(answer.headers.get("www-authenticate")).toStartWith("Bearer");
        expect(answer.body).toEqual(answers[0]?.body);
      }
      expect((await h.post(key, modern("tools/list"))).status).toBe(200);
    });
  });

  test("an unknown Origin is 403; the allowed one and none pass", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const foreign = await h.post(key, modern("tools/list"), { origin: "https://evil.example" });
      expect(foreign.status).toBe(403);
      expect(errorOf(foreign).message).toContain("origin");
      expect((await h.post(key, modern("tools/list"), { origin: ALLOWED_ORIGIN })).status).toBe(
        200,
      );
      expect((await h.post(key, modern("tools/list"))).status).toBe(200);
    });
  });

  test("GET and DELETE are 405 with Allow: POST, and no session id is ever issued", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      for (const method of ["GET", "DELETE"]) {
        const response = await h.send(key, { method });
        expect(response.status).toBe(405);
        expect(response.headers.get("allow")).toBe("POST");
      }
      const initialized = await h.post(
        key,
        legacy("initialize", { protocolVersion: LEGACY_LATEST }),
      );
      expect(initialized.status).toBe(200);
      expect(initialized.headers.get("mcp-session-id")).toBeNull();
    });
  });

  test("the key is rate limited per connection, and the window rolls over", async () => {
    await withMcp({ apps, rateLimit: { limit: 2, windowMs: 60_000 } }, async (h) => {
      const key = await connected(h);
      const other = (await h.connect(h.ws.a, h.users.owner)).key;
      expect((await h.post(key, modern("tools/list"))).status).toBe(200);
      expect((await h.post(key, modern("tools/list"))).status).toBe(200);
      const limited = await h.post(key, modern("tools/list"));
      expect(limited.status).toBe(429);
      expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
      expect((await h.post(other, modern("tools/list"))).status).toBe(200);

      h.advance(60_000);
      expect((await h.post(key, modern("tools/list"))).status).toBe(200);
    });
  });
});

describe("the body", () => {
  test("not JSON is -32700, a batch or a response is -32600, too large is 413", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const notJson = await h.send(key, { method: "POST", body: "{nope" });
      expect(notJson.status).toBe(400);
      expect(rpcFailure.parse(await notJson.json()).error.code).toBe(-32700);

      const batch = await h.post(key, { body: [modern("tools/list").body], headers: {} });
      expect(batch.status).toBe(400);
      expect(errorOf(batch).code).toBe(-32600);
      const response = await h.post(key, {
        body: { jsonrpc: "2.0", id: 1, result: {} },
        headers: {},
      });
      expect(errorOf(response).code).toBe(-32600);

      const huge = await h.send(key, { method: "POST", body: "x".repeat(1_048_577) });
      expect(huge.status).toBe(413);
    });
  });

  test("a notification is 202 with no body", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const accepted = await h.post(key, {
        body: { jsonrpc: "2.0", method: "notifications/initialized" },
        headers: {},
      });
      expect(accepted).toMatchObject({ status: 202, body: null });
    });
  });
});

describe("modern revision (2026-07-28)", () => {
  test("server/discover names the versions, capabilities and server", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const discovered = resultOf(await h.post(key, modern("server/discover")));
      expect(discovered).toMatchObject({
        resultType: "complete",
        supportedVersions: [MODERN_VERSION, "2025-11-25", "2025-06-18", "2025-03-26"],
        capabilities: { tools: { listChanged: false } },
        cacheScope: "private",
        _meta: { "io.modelcontextprotocol/serverInfo": { name: "khizana" } },
      });
    });
  });

  test("tools/list is cacheable per credential and carries output schemas", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const listed = resultOf(await h.post(key, modern("tools/list")));
      expect(listed).toMatchObject({ resultType: "complete", cacheScope: "private" });
      const tools = toolList.parse(listed).tools;
      expect(tools.every((tool) => tool.outputSchema?.type === "object")).toBe(true);
      expect(tools.every((tool) => !("$schema" in tool.inputSchema))).toBe(true);
    });
  });

  test("a header that disagrees with the body is -32020; a base64 Mcp-Name passes", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const call = modernCall(WHOAMI);
      const mismatches: Record<string, string>[] = [
        { "mcp-protocol-version": "2025-11-25" },
        { "mcp-method": "tools/list" },
        { "mcp-name": "platform_search" },
      ];
      for (const header of mismatches) {
        const refused = await h.post(key, call, header);
        expect(refused.status).toBe(400);
        expect(errorOf(refused).code).toBe(-32020);
      }
      const encoded = `=?base64?${btoa(WHOAMI)}?=`;
      const passed = await h.post(key, modernCall(WHOAMI), { "mcp-name": encoded });
      expect(callResult.parse(resultOf(passed)).isError).toBe(false);
    });
  });

  test("an unsupported version is -32022 with the supported list; missing _meta is -32602", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const unsupported = await h.post(key, modern("tools/list", {}, undefined, "2099-01-01"));
      expect(unsupported.status).toBe(400);
      expect(errorOf(unsupported)).toMatchObject({
        code: -32022,
        data: { requested: "2099-01-01", supported: expect.arrayContaining([MODERN_VERSION]) },
      });

      const bare = await h.post(key, {
        body: { jsonrpc: "2.0", id: 9, method: "tools/list", params: {} },
        headers: { "mcp-protocol-version": MODERN_VERSION, "mcp-method": "tools/list" },
      });
      expect(bare.status).toBe(400);
      expect(errorOf(bare).code).toBe(-32602);
    });
  });

  test("an unknown method is 404 -32601, an unknown tool is 400 -32602", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const method = await h.post(key, modern("resources/list"));
      expect(method.status).toBe(404);
      expect(errorOf(method).code).toBe(-32601);
      const tool = await h.post(key, modernCall("platform_nothing"));
      expect(tool.status).toBe(400);
      expect(errorOf(tool)).toMatchObject({
        code: -32602,
        message: "Unknown tool: platform_nothing",
      });
    });
  });
});

describe("legacy revisions, served without a session", () => {
  test("initialize echoes a supported version and falls back to the latest otherwise", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const echoed = resultOf(
        await h.post(key, legacy("initialize", { protocolVersion: "2025-06-18" })),
      );
      expect(echoed).toMatchObject({
        protocolVersion: "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "khizana" },
      });
      expect(echoed).not.toHaveProperty("resultType");
      const fallback = resultOf(
        await h.post(key, legacy("initialize", { protocolVersion: "2024-01-01" })),
      );
      expect(fallback).toMatchObject({ protocolVersion: LEGACY_LATEST });
    });
  });

  test("ping, tools/list and tools/call answer on 2025-11-25 with structured content", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      expect(resultOf(await h.post(key, legacy("ping", {}, LEGACY_LATEST)))).toEqual({});
      const listed = toolList.parse(
        resultOf(await h.post(key, legacy("tools/list", {}, LEGACY_LATEST))),
      );
      expect(listed.tools.map((tool) => tool.name)).toContain(WHOAMI);
      const called = callResult.parse(
        resultOf(await h.post(key, legacy("tools/call", { name: WHOAMI }, LEGACY_LATEST))),
      );
      expect(called.structuredContent).toMatchObject({ workspaceId: h.ws.a });
    });
  });

  test("2025-03-26, assumed without a header, gets no structured content or output schema", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const listed = toolList.parse(resultOf(await h.post(key, legacy("tools/list"))));
      expect(listed.tools.every((tool) => tool.outputSchema === undefined)).toBe(true);
      const called = callResult.parse(
        resultOf(await h.post(key, legacy("tools/call", { name: WHOAMI }))),
      );
      expect(called.structuredContent).toBeUndefined();
      expect(called.content.map((block) => block.type)).toEqual(["text"]);
    });
  });

  test("an unsupported MCP-Protocol-Version header is 400; an unknown method is -32601", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connected(h);
      const unsupported = await h.post(key, legacy("tools/list", {}, "2024-11-05"));
      expect(unsupported.status).toBe(400);
      expect(errorOf(unsupported).code).toBe(-32022);
      const unknown = await h.post(key, legacy("resources/list", {}, LEGACY_LATEST));
      expect(errorOf(unknown).code).toBe(-32601);
    });
  });
});
