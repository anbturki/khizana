import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { createFixtureMiniApp, PROBE_KIND } from "@khizana/mini-app-fixture";
import { formatRef } from "@khizana/shared/host";
import { z } from "zod";
import {
  LINK_AUDIT_ACTIONS,
  MCP_AUDIT_ACTIONS,
  MINI_APP_AUDIT_ACTIONS,
} from "../modules/audit/core/audit-actions";
import { CONNECTION_TOOL_NAMES } from "../modules/mcp/adapters/tools/connection-tools";
import { INSTALLATION_TOOL_NAMES } from "../modules/mcp/adapters/tools/installation-tools";
import { PLATFORM_TOOL_NAMES } from "../modules/mcp/adapters/tools/platform-tools";
import { type McpHarness, modernCall, withMcp } from "../modules/mcp/testing/mcp-harness";
import { callTool, errorOf, structured, toolNames } from "../modules/mcp/testing/wire-schemas";
import { install } from "./testing/host-harness";

const A = "fixture";
const B = "fixture-b";
const PING_A = "fixture_ping_host";
const GRANT: readonly HostPermission[] = ["references.read", "references.write", "search.write"];
const apps = [createFixtureMiniApp(), createFixtureMiniApp({ id: B, pingCommand: "ping_b" })];

const OWNER_TOOLS: readonly string[] = [
  INSTALLATION_TOOL_NAMES.install,
  INSTALLATION_TOOL_NAMES.configure,
  INSTALLATION_TOOL_NAMES.changeStatus,
  INSTALLATION_TOOL_NAMES.changePermissions,
];

const uri = (app: string, id: string) => formatRef({ app, kind: PROBE_KIND, id });
const installationOutput = z.object({
  app: z.string(),
  status: z.string(),
  grantedPermissions: z.array(z.string()),
  shown: z.boolean(),
});
const linkPage = z.object({ items: z.array(z.object({ linkId: z.string() })) });
const connectionList = z.object({
  items: z.array(z.object({ id: z.string(), current: z.boolean() })),
});

async function setup(h: McpHarness): Promise<void> {
  await install(h, h.ws.a, A, { grant: GRANT });
  await install(h, h.ws.a, B, { grant: GRANT });
}

function rows(h: McpHarness, action: string) {
  return h.audit.events.filter((event) => event.action === action);
}

describe("installation tools", () => {
  test("an owner lists them; an editor neither lists nor calls them", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const owner = await h.connect(h.ws.a, h.users.owner);
      const editor = await h.connect(h.ws.a, h.users.editor);

      expect(await toolNames(h, owner.key)).toEqual(expect.arrayContaining(OWNER_TOOLS));
      const editorNames = await toolNames(h, editor.key);
      expect(editorNames.filter((name) => OWNER_TOOLS.includes(name))).toEqual([]);

      const args = { app: A, action: "disable", confirm: true };
      const refused = await h.post(
        editor.key,
        modernCall(INSTALLATION_TOOL_NAMES.changeStatus, args),
      );
      expect(errorOf(refused)).toMatchObject({ code: -32602 });
      expect(await toolNames(h, editor.key)).toContain(PING_A);
    });
  });

  test("disabling an app through MCP hides its tools at once and writes both audit rows", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const owner = await h.connect(h.ws.a, h.users.owner);
      const editor = await h.connect(h.ws.a, h.users.editor);
      const args = { app: A, action: "disable" };

      const unconfirmed = await callTool(h, owner.key, INSTALLATION_TOOL_NAMES.changeStatus, args);
      expect(unconfirmed.isError).toBe(true);
      expect(unconfirmed.content[0]?.text).toContain("confirm");
      expect(await toolNames(h, editor.key)).toContain(PING_A);

      const confirmed = { ...args, confirm: true };
      const disabled = await callTool(
        h,
        owner.key,
        INSTALLATION_TOOL_NAMES.changeStatus,
        confirmed,
      );
      expect(structured(disabled, installationOutput)).toMatchObject({
        app: A,
        status: "disabled",
      });
      expect(await toolNames(h, editor.key)).not.toContain(PING_A);

      expect(rows(h, MINI_APP_AUDIT_ACTIONS.disabled)).toEqual([
        expect.objectContaining({
          workspaceId: h.ws.a,
          source: "mcp",
          actor: expect.objectContaining({ kind: "mcp_client", id: owner.id }),
          target: { kind: "mini_app_installation", id: A },
        }),
      ]);
      const calls = rows(h, MCP_AUDIT_ACTIONS.toolCalled).map((row) => [
        row.target?.id,
        row.result,
      ]);
      expect(calls).toEqual([
        [INSTALLATION_TOOL_NAMES.changeStatus, "failure"],
        [INSTALLATION_TOOL_NAMES.changeStatus, "success"],
      ]);
    });
  });

  test("an app installed in another workspace is not found from this one", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const inB = await h.connect(h.ws.b, h.users.outsider);
      const args = { app: A, action: "disable", confirm: true };
      const result = await callTool(h, inB.key, INSTALLATION_TOOL_NAMES.changeStatus, args);
      expect(result.isError).toBe(true);
      expect(result.content[0]?.text).toMatch(/not found/i);
      expect(rows(h, MINI_APP_AUDIT_ACTIONS.disabled)).toEqual([]);
    });
  });

  test("install and permission changes go through the same consent rules as HTTP", async () => {
    await withMcp({ apps }, async (h) => {
      const owner = await h.connect(h.ws.b, h.users.outsider);
      const base = { app: A, audience: "all_members", activationPolicy: "default_on" };

      const missing = await callTool(h, owner.key, INSTALLATION_TOOL_NAMES.install, {
        ...base,
        grant: [],
        confirm: true,
      });
      expect(missing.isError).toBe(true);
      expect(missing.content[0]?.text).toContain("references.read");

      const installed = await callTool(h, owner.key, INSTALLATION_TOOL_NAMES.install, {
        ...base,
        grant: ["references.read"],
        confirm: true,
      });
      expect(structured(installed, installationOutput)).toMatchObject({ status: "installed" });

      const change = INSTALLATION_TOOL_NAMES.changePermissions;
      const granted = await callTool(h, owner.key, change, {
        app: A,
        action: "grant",
        permissions: ["search.write"],
        confirm: true,
      });
      expect(structured(granted, installationOutput).grantedPermissions).toEqual([
        "search.write",
        "references.read",
      ]);
      const required = await callTool(h, owner.key, change, {
        app: A,
        action: "revoke",
        permissions: ["references.read"],
        confirm: true,
      });
      expect(required.isError).toBe(true);
      expect(required.content[0]?.text).toContain("cannot be revoked");
      const installs = rows(h, MINI_APP_AUDIT_ACTIONS.installed).map((row) => row.result);
      expect(installs).toEqual(["failure", "success"]);
      expect(rows(h, MINI_APP_AUDIT_ACTIONS.permissionsGranted)).toHaveLength(1);
    });
  });

  test("a viewer hides an app for themselves only", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const viewer = await h.connect(h.ws.a, h.users.viewer);
      const editor = await h.connect(h.ws.a, h.users.editor);
      const hidden = await callTool(h, viewer.key, INSTALLATION_TOOL_NAMES.setVisibility, {
        app: A,
        choice: "hidden",
      });
      expect(structured(hidden, installationOutput)).toMatchObject({ app: A, shown: false });
      expect(await toolNames(h, editor.key)).toContain(PING_A);
      expect(rows(h, MINI_APP_AUDIT_ACTIONS.hidden)).toHaveLength(1);
    });
  });
});

describe("platform_delete_link", () => {
  test("an editor removes a link with confirm; a viewer cannot call it; workspace B cannot see it", async () => {
    await withMcp({ apps }, async (h) => {
      await setup(h);
      const editor = await h.connect(h.ws.a, h.users.editor);
      const viewer = await h.connect(h.ws.a, h.users.viewer);
      const inB = await h.connect(h.ws.b, h.users.outsider);
      const link = { from: uri(A, "granted-1"), to: uri(B, "granted-2"), kind: "related" };
      await callTool(h, editor.key, PLATFORM_TOOL_NAMES.createLink, link);
      const query = { anchor: uri(A, "granted-1"), direction: "outgoing" };
      const listed = await callTool(h, editor.key, PLATFORM_TOOL_NAMES.listLinks, query);
      const [first] = structured(listed, linkPage).items;
      const linkId = first?.linkId ?? "";

      const fromViewer = await h.post(
        viewer.key,
        modernCall(PLATFORM_TOOL_NAMES.deleteLink, { linkId, confirm: true }),
      );
      expect(errorOf(fromViewer)).toMatchObject({ code: -32602 });
      const fromB = await callTool(h, inB.key, PLATFORM_TOOL_NAMES.deleteLink, {
        linkId,
        confirm: true,
      });
      expect(fromB.isError).toBe(true);
      expect(fromB.content[0]?.text).toMatch(/not found/i);

      const removed = await callTool(h, editor.key, PLATFORM_TOOL_NAMES.deleteLink, {
        linkId,
        confirm: true,
      });
      expect(removed.structuredContent).toEqual({ linkId, deleted: true });
      const after = await callTool(h, editor.key, PLATFORM_TOOL_NAMES.listLinks, query);
      expect(structured(after, linkPage).items).toEqual([]);
      expect(rows(h, LINK_AUDIT_ACTIONS.deleted)).toEqual([
        expect.objectContaining({ workspaceId: h.ws.a, source: "mcp" }),
      ]);
    });
  });
});

describe("platform_match_ref", () => {
  test("a web address of an app the caller opens becomes its reference; another app's is null", async () => {
    await withMcp({ apps }, async (h) => {
      await install(h, h.ws.a, A, { grant: GRANT });
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const match = PLATFORM_TOOL_NAMES.matchRef;
      const found = await callTool(h, key, match, { text: "/apps/fixture/probes/granted-1" });
      expect(found.structuredContent).toEqual({ uri: uri(A, "granted-1") });
      const elsewhere = await callTool(h, key, match, { text: "/apps/fixture-b/probes/granted-1" });
      expect(elsewhere.structuredContent).toEqual({ uri: null });
    });
  });
});

describe("connection tools", () => {
  test("a member lists their connections and revokes another; its key stops at once", async () => {
    await withMcp({ apps }, async (h) => {
      const current = await h.connect(h.ws.a, h.users.viewer);
      const other = await h.connect(h.ws.a, h.users.viewer);
      const listed = await callTool(h, current.key, CONNECTION_TOOL_NAMES.list);
      const items = structured(listed, connectionList).items;
      expect(items.map((item) => [item.id, item.current]).sort()).toEqual(
        [
          [current.id, true],
          [other.id, false],
        ].sort(),
      );

      const revoke = CONNECTION_TOOL_NAMES.revoke;
      const unconfirmed = await callTool(h, current.key, revoke, { connectionId: other.id });
      expect(unconfirmed.isError).toBe(true);
      expect((await h.post(other.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(200);

      const revoked = await callTool(h, current.key, revoke, {
        connectionId: other.id,
        confirm: true,
      });
      expect(revoked.structuredContent).toEqual({ connectionId: other.id, revoked: true });
      expect((await h.post(other.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(401);
      expect(rows(h, MCP_AUDIT_ACTIONS.tokenRevoked)).toEqual([
        expect.objectContaining({
          source: "mcp",
          target: { kind: "mcp_connection", id: other.id },
        }),
      ]);
    });
  });

  test("another member's or another workspace's connection is not found", async () => {
    await withMcp({ apps }, async (h) => {
      const mine = await h.connect(h.ws.a, h.users.viewer);
      const editors = await h.connect(h.ws.a, h.users.editor);
      const inB = await h.connect(h.ws.b, h.users.outsider);
      const revoke = CONNECTION_TOOL_NAMES.revoke;
      for (const target of [editors, inB]) {
        const args = { connectionId: target.id, confirm: true };
        const result = await callTool(h, mine.key, revoke, args);
        expect(result.isError).toBe(true);
        expect(result.content[0]?.text).toMatch(/not found/i);
        expect((await h.post(target.key, modernCall(PLATFORM_TOOL_NAMES.whoami))).status).toBe(200);
      }
    });
  });
});
