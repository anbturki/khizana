import { describe, expect, test } from "bun:test";
import {
  AGENT_CLIENT_KINDS,
  type AgentIdentity,
  AUDIT_SOURCES,
  agentIdentitySchema,
  CANVAS_CONTENT_VERSION,
  PAGE_KIND,
} from "@khizana/shared/host";
import { z } from "zod";
import { MCP_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { CONNECTION_TOOL_NAMES } from "../modules/mcp/adapters/tools/connection-tools";
import { PAGE_TOOL_NAMES } from "../modules/mcp/adapters/tools/page-tools";
import { REMINDER_TOOL_NAMES } from "../modules/mcp/adapters/tools/reminder-tools";
import {
  type ClientInfo,
  type McpHarness,
  modernCall,
  withMcp,
} from "../modules/mcp/testing/mcp-harness";
import { callResult, resultOf, structured } from "../modules/mcp/testing/wire-schemas";
import { workspacePath } from "./testing/host-harness";

const CLAUDE_CODE: ClientInfo = { name: "claude-code", version: "2.1.0" };
const UNKNOWN: ClientInfo = { name: "Zed Editor" };

const activity = z.object({
  data: z.array(
    z.object({
      action: z.string(),
      source: z.enum(AUDIT_SOURCES),
      agent: agentIdentitySchema.nullable(),
    }),
  ),
});
type ActivityItem = z.infer<typeof activity>["data"][number];

const [, CLAUDE_CODE_KIND] = AGENT_CLIENT_KINDS;
const agentField = agentIdentitySchema.nullable();
const pageWire = z.object({
  id: z.string(),
  createdBy: z.string(),
  updatedBy: z.string(),
  createdAgent: agentField,
  updatedAgent: agentField,
  createdAt: z.string(),
  updatedAt: z.string(),
});
const treeWire = z.object({ data: z.array(pageWire) });
const versionsWire = z.object({
  data: z.array(z.object({ version: z.number(), actorId: z.string(), agent: agentField })),
});
const spaceWire = z.object({ id: z.string(), rootPageId: z.string() });
const createdOutput = z.object({ id: z.string() });
const CANVAS = {
  v: CANVAS_CONTENT_VERSION,
  styles: "",
  boards: [{ id: "home", title: "Home", x: 0, y: 0, w: 1440, h: 900, html: "<h1>Hi</h1>" }],
};

async function callAs(
  h: McpHarness,
  key: string,
  clientInfo: ClientInfo,
  tool: string,
  args: object,
) {
  const result = callResult.parse(resultOf(await h.post(key, modernCall(tool, args, clientInfo))));
  expect(result.isError).toBe(false);
}

async function getAs<S extends z.ZodType>(
  h: McpHarness,
  path: string,
  schema: S,
): Promise<z.output<S>> {
  const response = await h.callMcpHost("GET", workspacePath(h.ws.a, path), { as: h.users.owner });
  expect(response.status).toBe(200);
  return schema.parse(response.body);
}

async function activityOf(h: McpHarness): Promise<readonly ActivityItem[]> {
  const feed = await h.callMcpHost("GET", workspacePath(h.ws.a, "/activity"), {
    as: h.users.owner,
  });
  return activity.parse(feed.body).data;
}

describe("the agent behind an MCP action", () => {
  test("the activity feed names the surface and the agent each client reported", async () => {
    await withMcp({ apps: [], realAudit: true }, async (h) => {
      const { key } = await h.connect(h.ws.a, h.users.owner);
      const spare = await h.connect(h.ws.a, h.users.owner);
      const revoke = { connectionId: spare.id, confirm: true };
      await callAs(h, key, CLAUDE_CODE, CONNECTION_TOOL_NAMES.revoke, revoke);
      const timeZone = { timeZone: "Asia/Tokyo" };
      await callAs(h, key, UNKNOWN, REMINDER_TOOL_NAMES.setTimeZone, timeZone);

      const items = await activityOf(h);
      const created: ActivityItem = {
        action: MCP_AUDIT_ACTIONS.tokenCreated,
        source: "web",
        agent: null,
      };
      expect(items.filter((item) => item.source !== "mcp")).toEqual([created, created]);

      const claudeCode: AgentIdentity = {
        kind: "claude-code",
        name: "claude-code",
        version: "2.1.0",
      };
      const called = MCP_AUDIT_ACTIONS.toolCalled;
      expect(items).toContainEqual({ action: called, source: "mcp", agent: claudeCode });
      const revoked = MCP_AUDIT_ACTIONS.tokenRevoked;
      expect(items).toContainEqual({ action: revoked, source: "mcp", agent: claudeCode });
      const other: AgentIdentity = { kind: "other", name: "Zed Editor" };
      expect(items).toContainEqual({ action: called, source: "mcp", agent: other });
    });
  });

  test("a page names the agent that created and last edited it, until a person edits it", async () => {
    await withMcp({ apps: [] }, async (h) => {
      const { key } = await h.connect(h.ws.a, h.users.owner);
      const asOwner = { as: h.users.owner };
      const spaceCall = await h.callMcpHost("POST", workspacePath(h.ws.a, "/spaces"), {
        ...asOwner,
        body: { name: "Notes" },
      });
      const space = spaceWire.parse(spaceCall.body);
      const args = { parentId: space.rootPageId, kind: PAGE_KIND.canvas, content: CANVAS };
      const call = modernCall(PAGE_TOOL_NAMES.createPage, args, CLAUDE_CODE);
      const result = callResult.parse(resultOf(await h.post(key, call)));
      const { id } = structured(result, createdOutput);

      const byAgent = await getAs(h, `/pages/${id}`, pageWire);
      expect(byAgent.createdAgent?.kind).toBe(CLAUDE_CODE_KIND);
      expect(byAgent.updatedAgent?.kind).toBe(CLAUDE_CODE_KIND);
      expect(byAgent.createdBy).toBe(h.users.owner);
      const tree = await getAs(h, `/spaces/${space.id}/pages`, treeWire);
      const listed = tree.data.find((item) => item.id === id);
      expect(listed?.updatedAgent?.kind).toBe(CLAUDE_CODE_KIND);
      const root = tree.data.find((item) => item.id === space.rootPageId);
      expect(root?.createdAgent).toBeNull();

      const edit = await h.callMcpHost("PATCH", workspacePath(h.ws.a, `/pages/${id}`), {
        ...asOwner,
        body: { title: "Renamed in the app" },
      });
      expect(edit.status).toBe(200);
      const byPerson = await getAs(h, `/pages/${id}`, pageWire);
      expect(byPerson.updatedAgent).toBeNull();
      expect(byPerson.createdAgent?.kind).toBe(CLAUDE_CODE_KIND);

      const versions = await getAs(h, `/pages/${id}/versions`, versionsWire);
      expect(versions.data.map((version) => version.agent?.kind)).toEqual([CLAUDE_CODE_KIND]);
    });
  });
});
