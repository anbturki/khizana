import { describe, expect, test } from "bun:test";
import { appRecord, file, link, miniAppInstallation, searchDocument } from "@khizana/db/host";
import type { HostPermission } from "@khizana/host-sdk";
import { createFixtureMiniApp, PROBE_KIND } from "@khizana/mini-app-fixture";
import { formatRef, MINI_APP_PURGE_GRACE_DAYS } from "@khizana/shared/host";
import { WORK_RESOURCE_KIND } from "@khizana/shared/work";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { MINI_APP_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { INSTALLATION_TOOL_NAMES } from "../modules/mcp/adapters/tools/installation-tools";
import { type McpHarness, withMcp } from "../modules/mcp/testing/mcp-harness";
import { callTool, structured } from "../modules/mcp/testing/wire-schemas";
import { FIRST_PARTY_MINI_APPS } from "./first-party-mini-apps";
import {
  DEFAULT_GRANT,
  type HostHarness,
  install,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const WORK = "work";
const FIXTURE = "fixture";
const DAY_MS = 86_400_000;
const WORK_GRANT: readonly HostPermission[] = [
  "records.write",
  "search.write",
  "references.read",
  "references.write",
  "events.publish",
];
const FIXTURE_GRANT: readonly HostPermission[] = [
  ...DEFAULT_GRANT,
  "references.write",
  "search.write",
  "files.write",
];
const apps = [FIRST_PARTY_MINI_APPS.work, createFixtureMiniApp()];

const installationBody = z.object({ status: z.string(), purgeAfter: z.string().nullable() });
const projectList = z.object({ projects: z.array(z.unknown()) });

const task = formatRef({ app: WORK, kind: WORK_RESOURCE_KIND.task, id: "PRS-1" });
const probe = (id: string) => formatRef({ app: FIXTURE, kind: PROBE_KIND, id });

function installationPath(workspaceId: string, app: string, rest = "") {
  return workspacePath(workspaceId, `/installations/${app}${rest}`);
}

function ownerOf(h: HostHarness, workspaceId: string): string {
  return workspaceId === h.ws.a ? h.users.owner : h.users.outsider;
}

async function appCall(
  h: HostHarness,
  workspaceId: string,
  app: string,
  rest: string,
  body?: unknown,
) {
  const as = workspaceId === h.ws.a ? h.users.editor : h.users.outsider;
  const result = await h.call(
    body === undefined ? "GET" : "POST",
    workspacePath(workspaceId, `/apps/${app}${rest}`),
    { as, body },
  );
  expect({ rest, status: result.status }).toEqual({ rest, status: 200 });
  return result.body;
}

async function seedWork(h: HostHarness, workspaceId: string): Promise<void> {
  expect((await install(h, workspaceId, WORK, { grant: WORK_GRANT })).status).toBe(201);
  await appCall(h, workspaceId, WORK, "/projects", { key: "PRS", name: "Khizana" });
  await appCall(h, workspaceId, WORK, "/captured_tasks", { title: "Purge me" });
}

async function counts(h: HostHarness, workspaceId: string, app: string) {
  const records = await h.db.$count(
    appRecord,
    and(eq(appRecord.workspaceId, workspaceId), eq(appRecord.app, app)),
  );
  const documents = await h.db.$count(
    searchDocument,
    and(eq(searchDocument.workspaceId, workspaceId), eq(searchDocument.app, app)),
  );
  const links = await h.db.$count(
    link,
    and(eq(link.workspaceId, workspaceId), eq(link.fromApp, app)),
  );
  return { records, documents, links };
}

async function linksTo(h: HostHarness, workspaceId: string, app: string) {
  return h.db
    .select({ fromApp: link.fromApp, targetState: link.targetState })
    .from(link)
    .where(and(eq(link.workspaceId, workspaceId), eq(link.toApp, app)));
}

async function installationRow(h: HostHarness, workspaceId: string, app: string) {
  const [row] = await h.db
    .select()
    .from(miniAppInstallation)
    .where(and(eq(miniAppInstallation.workspaceId, workspaceId), eq(miniAppInstallation.app, app)));
  return row;
}

function purge(h: HostHarness, workspaceId: string, app: string, as: string, body?: unknown) {
  return h.call("POST", installationPath(workspaceId, app, "/purge"), { as, body });
}

async function uninstall(h: HostHarness, workspaceId: string, app: string): Promise<void> {
  const removed = await h.call("DELETE", installationPath(workspaceId, app), {
    as: ownerOf(h, workspaceId),
  });
  expect(removed.status).toBe(204);
}

function tickAfter(h: HostHarness, days: number): Promise<void> {
  return h
    .host()
    .durable.runtimeFor("in_process")
    .tick(new Date(Date.now() + days * DAY_MS));
}

function actions(h: HostHarness, action: string) {
  return h.audit.events.filter((event) => event.action === action && event.result === "success");
}

async function scheduleOverMcp(h: McpHarness): Promise<void> {
  const owner = await h.connect(h.ws.a, h.users.owner);
  const args = { app: WORK, action: "purge", confirm: true };
  const result = await callTool(h, owner.key, INSTALLATION_TOOL_NAMES.deleteData, args);
  expect(structured(result, installationBody).status).toBe("purge_pending");
}

describe("uninstall with purge", () => {
  test("an owner purges an uninstalled app after the grace period; nothing else is touched", async () => {
    await withMcp({ apps }, async (h) => {
      await seedWork(h, h.ws.a);
      await seedWork(h, h.ws.b);
      expect((await install(h, h.ws.a, FIXTURE, { grant: FIXTURE_GRANT })).status).toBe(201);
      await appCall(h, h.ws.a, FIXTURE, "/probes/granted-1/index", { title: "Kept probe" });
      const linkAs = { as: h.users.editor };
      for (const body of [
        { from: task, to: probe("granted-1"), kind: "blocks" },
        { from: probe("granted-2"), to: task, kind: "blocks" },
        { from: probe("granted-1"), to: probe("granted-3"), kind: "blocks" },
      ]) {
        const created = await h.call("POST", workspacePath(h.ws.a, "/links"), { ...linkAs, body });
        expect(created.status).toBe(201);
      }
      const before = await counts(h, h.ws.a, WORK);
      expect(before.records).toBeGreaterThan(0);
      expect(before.documents).toBeGreaterThan(0);
      expect(before.links).toBe(1);
      const fixtureBefore = await counts(h, h.ws.a, FIXTURE);
      const workInB = await counts(h, h.ws.b, WORK);

      const whileInstalled = await purge(h, h.ws.a, WORK, h.users.owner, { confirm: true });
      expect(whileInstalled.status).toBe(409);
      await uninstall(h, h.ws.a, WORK);
      expect((await purge(h, h.ws.a, WORK, h.users.editor, { confirm: true })).status).toBe(403);
      expect((await purge(h, h.ws.a, WORK, h.users.owner, {})).status).toBe(422);
      expect((await purge(h, h.ws.b, WORK, h.users.owner, { confirm: true })).status).toBe(404);

      const scheduled = await purge(h, h.ws.a, WORK, h.users.owner, { confirm: true });
      expect(scheduled.status).toBe(200);
      const pending = installationBody.parse(scheduled.body);
      expect(pending.status).toBe("purge_pending");
      const graceMs = Date.parse(pending.purgeAfter ?? "") - Date.now();
      expect(Math.round(graceMs / DAY_MS)).toBe(MINI_APP_PURGE_GRACE_DAYS);
      expect(await counts(h, h.ws.a, WORK)).toEqual(before);

      const cancelled = await h.call("DELETE", installationPath(h.ws.a, WORK, "/purge"), {
        as: h.users.owner,
      });
      expect(installationBody.parse(cancelled.body)).toEqual({
        status: "uninstalled",
        purgeAfter: null,
      });
      await scheduleOverMcp(h);
      expect(actions(h, MINI_APP_AUDIT_ACTIONS.purgeScheduled)).toHaveLength(2);
      expect(actions(h, MINI_APP_AUDIT_ACTIONS.purgeCancelled)).toHaveLength(1);

      await tickAfter(h, MINI_APP_PURGE_GRACE_DAYS - 1);
      expect(await counts(h, h.ws.a, WORK)).toEqual(before);
      await tickAfter(h, MINI_APP_PURGE_GRACE_DAYS + 1);

      expect(await counts(h, h.ws.a, WORK)).toEqual({ records: 0, documents: 0, links: 0 });
      expect(await linksTo(h, h.ws.a, WORK)).toEqual([
        { fromApp: FIXTURE, targetState: "deleted" },
      ]);
      expect(await linksTo(h, h.ws.a, FIXTURE)).toEqual([
        { fromApp: FIXTURE, targetState: "live" },
      ]);
      expect(await counts(h, h.ws.a, FIXTURE)).toEqual(fixtureBefore);
      expect(await counts(h, h.ws.b, WORK)).toEqual(workInB);
      expect(await installationRow(h, h.ws.a, WORK)).toMatchObject({
        status: "purged",
        purgeAfter: null,
        purgedAt: expect.any(Date),
        settings: {},
        grantedPermissions: [],
      });
      expect(actions(h, MINI_APP_AUDIT_ACTIONS.purged)).toEqual([
        expect.objectContaining({
          workspaceId: h.ws.a,
          target: { kind: "mini_app_installation", id: WORK },
          summary: {
            removed: expect.objectContaining({
              records: before.records,
              outgoing_links: 1,
              incoming_links: 1,
            }),
          },
        }),
      ]);

      await tickAfter(h, MINI_APP_PURGE_GRACE_DAYS + 2);
      expect(actions(h, MINI_APP_AUDIT_ACTIONS.purged)).toHaveLength(1);
      expect((await install(h, h.ws.a, WORK, { grant: WORK_GRANT })).status).toBe(201);
      expect(projectList.parse(await appCall(h, h.ws.a, WORK, "/projects")).projects).toEqual([]);
    });
  });

  test("a purge deletes the app's files in that workspace only", async () => {
    await withHost({ apps }, async (h) => {
      for (const workspaceId of [h.ws.a, h.ws.b]) {
        expect((await install(h, workspaceId, FIXTURE, { grant: FIXTURE_GRANT })).status).toBe(201);
        await appCall(h, workspaceId, FIXTURE, "/probes/p1/files", { name: "a.txt", text: "hi" });
      }
      expect(h.objects.keys()).toHaveLength(2);
      await uninstall(h, h.ws.b, FIXTURE);
      expect((await purge(h, h.ws.b, FIXTURE, h.users.outsider, { confirm: true })).status).toBe(
        200,
      );

      await tickAfter(h, MINI_APP_PURGE_GRACE_DAYS + 1);

      const fileStatus = (workspaceId: string) =>
        h.db.select({ status: file.status }).from(file).where(eq(file.workspaceId, workspaceId));
      expect(await fileStatus(h.ws.b)).toEqual([{ status: "deleted" }]);
      expect(await fileStatus(h.ws.a)).toEqual([{ status: "attached" }]);
      expect(h.objects.keys()).toHaveLength(1);
    });
  });
});
