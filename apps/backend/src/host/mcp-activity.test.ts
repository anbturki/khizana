import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { createFixtureMiniApp } from "@khizana/mini-app-fixture";
import { z } from "zod";
import { type McpHarness, withMcp } from "../modules/mcp/testing/mcp-harness";
import { callTool } from "../modules/mcp/testing/wire-schemas";
import { install, workspacePath } from "./testing/host-harness";

const A = "fixture";
const GRANT: readonly HostPermission[] = ["references.read", "references.write", "search.write"];
const INDEX = "fixture_index_probe";
const PING = "fixture_ping_host";
const apps = [createFixtureMiniApp()];

const inbox = z.object({
  data: z.array(z.object({ app: z.string(), title: z.string(), body: z.string() })),
});

async function inboxOf(h: McpHarness, userId: string) {
  const answer = await h.callMcpHost("GET", workspacePath(h.ws.a, "/notifications"), {
    as: userId,
  });
  return inbox.parse(answer.body).data;
}

async function connect(h: McpHarness, userId: string) {
  await install(h, h.ws.a, A, { grant: GRANT });
  return (await h.connect(h.ws.a, userId)).key;
}

describe("agent activity notifications", () => {
  test("a write over MCP notifies the member once, however many writes follow", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connect(h, h.users.owner);
      await callTool(h, key, INDEX, { probeId: "granted-1" });
      await callTool(h, key, INDEX, { probeId: "granted-2" });

      const [only, ...rest] = await inboxOf(h, h.users.owner);
      expect(rest).toEqual([]);
      expect(only).toMatchObject({ app: A });
      expect(only?.body).toContain("Index a probe");
    });
  });

  test("a read creates no notification", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connect(h, h.users.owner);
      await callTool(h, key, PING, {});
      expect(await inboxOf(h, h.users.owner)).toEqual([]);
    });
  });

  test("an editor's agent also notifies the owner, and the owner's agent notifies only the owner", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connect(h, h.users.editor);
      await callTool(h, key, INDEX, { probeId: "granted-3" });
      expect(await inboxOf(h, h.users.editor)).toHaveLength(1);
      expect(await inboxOf(h, h.users.owner)).toHaveLength(1);
      expect(await inboxOf(h, h.users.viewer)).toEqual([]);
    });
  });

  test("switching the agent activity category off stops it", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connect(h, h.users.owner);
      await h.callMcpHost("PUT", workspacePath(h.ws.a, "/notification_settings"), {
        as: h.users.owner,
        body: { app: A, category: "agent_activity", channel: "in_app", enabled: false },
      });
      await callTool(h, key, INDEX, { probeId: "granted-4" });
      const unread = await h.callMcpHost(
        "GET",
        workspacePath(h.ws.a, "/notifications?unread=true"),
        {
          as: h.users.owner,
        },
      );
      expect(inbox.parse(unread.body).data).toEqual([]);
    });
  });
});
