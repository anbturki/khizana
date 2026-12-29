import { describe, expect, test } from "bun:test";
import { appRecord } from "@khizana/db/host";
import type { HostPermission } from "@khizana/host-sdk";
import { COLLECTIONS, TRANSFER_TYPE, type WorkItem, workItemSchema } from "@khizana/mini-app-work";
import {
  DEFAULT_STATUS_NAME,
  DEFAULT_TASK_FIELDS,
  STATUS_CATEGORIES,
  STATUS_CATEGORY,
  WORK_LIMITS,
} from "@khizana/shared/work";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { MINI_APP_AUDIT_ACTIONS } from "../modules/audit/core/audit-actions";
import { withMcp } from "../modules/mcp/testing/mcp-harness";
import { toolNames } from "../modules/mcp/testing/wire-schemas";
import { FIRST_PARTY_MINI_APPS } from "./first-party-mini-apps";
import {
  type HostHarness,
  type HttpResult,
  install,
  issuePaths,
  withHost,
  workspacePath,
} from "./testing/host-harness";

const APP = "work";
const apps = [FIRST_PARTY_MINI_APPS.work];
const GRANT: readonly HostPermission[] = [
  "records.write",
  "search.write",
  "references.read",
  "references.write",
  "events.publish",
];
const BULK = 25;

const keysBody = z.object({ keys: z.array(z.string()) });
const rowsBody = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.array(z.unknown())),
  total: z.number(),
  next: z.string().nullable(),
});
const exported = z.object({ items: z.array(workItemSchema) });
const projectBody = z.object({
  project: z.object({
    statuses: z.array(z.object({ name: z.string(), category: z.string() })),
  }),
});

function path(workspaceId: string, rest: string): string {
  return workspacePath(workspaceId, `/apps/${APP}${rest}`);
}

async function ok(h: HostHarness, method: string, rest: string, body?: unknown) {
  const result = await h.call(method, path(h.ws.a, rest), { as: h.users.editor, body });
  expect({ status: result.status, body: result.body }).toMatchObject({ status: 200 });
  return result.body;
}

async function storedCollections(h: HostHarness, workspaceId: string): Promise<string[]> {
  const rows = await h.db
    .selectDistinct({ collection: appRecord.collection })
    .from(appRecord)
    .where(and(eq(appRecord.workspaceId, workspaceId), eq(appRecord.app, APP)));
  return rows.map((row) => row.collection).sort();
}

function auditActions(h: HostHarness, workspaceId: string): string[] {
  return h.audit.events
    .filter((event) => event.workspaceId === workspaceId && event.action.startsWith(`${APP}.`))
    .map((event) => event.action);
}

async function setUpProject(h: HostHarness): Promise<void> {
  await ok(h, "POST", "/projects", { key: "prs", name: "Khizana", statuses: [] });
  for (const [name, category] of [
    ["Inbox", "backlog"],
    ["Next", "todo"],
    ["Doing", "active"],
    ["Shipped", "done"],
  ]) {
    await ok(h, "POST", "/statuses", { project: "PRS", name, category });
  }
  await ok(h, "POST", "/labels", { project: "PRS", name: "api" });
  await ok(h, "POST", "/milestones", { project: "PRS", name: "Beta", due: "2026-12-01" });
}

describe("work mini-app over the host", () => {
  test("projects, tasks, links, milestones, bulk writes, reads and audit", async () => {
    await withHost({ apps }, async (h) => {
      expect((await install(h, h.ws.a, APP, { grant: GRANT })).status).toBe(201);
      await ok(h, "POST", "/projects", { key: "OPS", name: "Ops", statuses: [] });
      const statusless = await h.call("POST", path(h.ws.a, "/captured_tasks"), {
        as: h.users.editor,
        body: { title: "Too early", project: "OPS" },
      });
      expect(statusless.status).toBe(422);
      expect(JSON.stringify(statusless.body)).toContain("has no statuses yet");
      await ok(h, "DELETE", "/projects/OPS", { confirm: true });

      await setUpProject(h);
      const captured = await ok(h, "POST", "/captured_tasks", { title: "Wire the gateway" });
      expect(captured).toEqual({ key: "PRS-1", project: "PRS", status: "Inbox" });

      const created = keysBody.parse(
        await ok(h, "POST", "/tasks", {
          tasks: [
            {
              project: "PRS",
              title: "Design schema",
              status: "Next",
              priority: "high",
              labels: ["api"],
            },
            { project: "PRS", title: "Write migration", parent: "PRS-1", milestone: "Beta" },
            { project: "PRS", title: "Ship beta", milestone: "Beta", due: "2026-11-30" },
          ],
        }),
      );
      expect(created.keys).toEqual(["PRS-2", "PRS-3", "PRS-4"]);

      await ok(h, "POST", "/task_links", { key: "PRS-4", kind: "blocked-by", target: "PRS-3" });
      const loop = await h.call("POST", path(h.ws.a, "/task_links"), {
        as: h.users.editor,
        body: { key: "PRS-3", kind: "blocked-by", target: "PRS-4" },
      });
      expect(loop.status).toBe(409);
      const detail = await ok(h, "GET", "/tasks/PRS-1?include=subtasks&include=links");
      expect(detail).toMatchObject({
        task: { key: "PRS-1", status: "Inbox", category: "backlog" },
        subtasks: [{ key: "PRS-3", title: "Write migration" }],
      });
      expect(await ok(h, "GET", "/tasks/PRS-3?include=links")).toMatchObject({
        links: { blockedBy: [], blocks: ["PRS-4"] },
      });

      expect(
        await ok(h, "PATCH", "/tasks", { keys: ["PRS-3"], patch: { status: "Shipped" } }),
      ).toEqual({
        keys: ["PRS-3"],
        changed: 1,
      });
      expect(await ok(h, "GET", "/milestones?project=PRS")).toMatchObject({
        milestones: [{ name: "Beta", done: 1, total: 2, completed: false }],
      });
      await ok(h, "PATCH", "/tasks", { keys: ["PRS-4"], patch: { status: "Shipped" } });
      expect(await ok(h, "GET", "/milestones")).toMatchObject({
        milestones: [{ name: "Beta", done: 2, total: 2, completed: true }],
      });

      const bulk = keysBody.parse(
        await ok(h, "POST", "/tasks", {
          tasks: Array.from({ length: BULK }, (_, index) => ({
            project: "PRS",
            title: bulkTitle(index + 1),
          })),
        }),
      );
      expect(bulk.keys).toHaveLength(BULK);
      const updated = await ok(h, "PATCH", "/tasks", {
        keys: bulk.keys,
        patch: { priority: "low", addLabels: ["api"], assignee: h.users.editor },
      });
      expect(updated).toMatchObject({ changed: BULK });
      const actions = auditActions(h, h.ws.a);
      expect(actions.filter((action) => action === "work.task.created")).toHaveLength(3);
      expect(actions.filter((action) => action === "work.task.updated")).toHaveLength(3);
      expect(actions).toContain("work.project.created");
      expect(actions).toContain("work.status.created");
      expect(actions).toContain("work.task.linked");

      const listed = rowsBody.parse(
        await ok(h, "POST", "/task_queries", { filter: { assignee: ["me"], label: ["api"] } }),
      );
      expect(listed.columns).toEqual([...DEFAULT_TASK_FIELDS]);
      expect(listed.rows).toHaveLength(WORK_LIMITS.listDefault);
      expect(listed.rows[0]).toEqual(["PRS-5", bulkTitle(1), "Inbox", "low", null]);
      expect(listed.total).toBe(BULK);
      expect(listed.next).toBeNull();
      const bytes = new TextEncoder().encode(JSON.stringify(listed)).length;
      expect(bytes).toBeLessThan(4_000);

      expect(await ok(h, "POST", "/task_summaries", { by: "category" })).toEqual({
        by: "category",
        total: 29,
        groups: [
          ["backlog", 26],
          ["done", 2],
          ["todo", 1],
        ],
      });

      const found = await ok(h, "GET", "/search?text=migration");
      expect(found).toMatchObject({ hits: [{ key: "PRS-3", title: "Write migration" }] });

      await ok(h, "POST", "/views", {
        name: "Beta board",
        kind: "board",
        filter: { milestone: ["Beta"] },
        groupBy: "status",
      });
      const view = rowsBody.parse(await ok(h, "GET", "/views/Beta%20board/tasks"));
      expect(view.rows).toEqual([
        ["PRS-3", "Write migration", "Shipped", "none", null],
        ["PRS-4", "Ship beta", "Shipped", "none", "2026-11-30"],
      ]);
    });
  });

  test("another workspace's key is not found, and export then import round-trips", async () => {
    await withHost({ apps }, async (h) => {
      expect((await install(h, h.ws.a, APP, { grant: GRANT })).status).toBe(201);
      await setUpProject(h);
      await ok(h, "POST", "/tasks", {
        tasks: [{ project: "PRS", title: "First", labels: ["api"], milestone: "Beta" }],
      });
      await ok(h, "POST", "/tasks", {
        tasks: [{ project: "PRS", title: "Second", parent: "PRS-1", status: "Doing" }],
      });
      await ok(h, "POST", "/task_links", { key: "PRS-2", kind: "relates", target: "PRS-1" });
      await ok(h, "POST", "/views", {
        name: "Doing",
        kind: "list",
        filter: { category: ["active"] },
      });

      expect((await install(h, h.ws.b, APP, { grant: GRANT })).status).toBe(201);
      const asOutsider = (rest: string) =>
        h.call("GET", path(h.ws.b, rest), { as: h.users.outsider });
      expect((await asOutsider("/tasks/PRS-1")).status).toBe(404);
      const intoA = await h.call("GET", path(h.ws.a, "/tasks/PRS-1"), { as: h.users.outsider });
      expect(intoA.status).toBe(404);

      const first = exported.parse(await ok(h, "GET", "/exports/work"));
      expect(first.items.map((item: WorkItem) => item.type)).toEqual([
        "project",
        "milestone",
        "view",
        "task",
        "task",
      ]);
      expect(await importIntoB(h, first.items)).toEqual({ created: 5, updated: 0, unchanged: 0 });
      expect(await importIntoB(h, first.items)).toEqual({ created: 0, updated: 0, unchanged: 5 });
      const second = exported.parse((await asOutsider("/exports/work")).body);
      const ownedByImporter = first.items.map((item) =>
        item.type === TRANSFER_TYPE.task ? { ...item, owner: h.users.outsider } : item,
      );
      expect(second.items).toEqual(ownedByImporter);
      expect(auditActions(h, h.ws.b)).toEqual(["work.data.imported", "work.data.imported"]);

      const next = await h.call("POST", path(h.ws.b, "/captured_tasks"), {
        as: h.users.outsider,
        body: { title: "After import" },
      });
      expect(next.body).toMatchObject({ key: "PRS-3" });
    });
  });

  test("racing writers, a cap overflow and search without the index", async () => {
    await withHost({ apps }, async (h) => {
      const grant = GRANT.filter((permission) => permission !== "search.write");
      expect((await install(h, h.ws.a, APP, { grant })).status).toBe(201);
      const call = (method: string, rest: string, body: unknown) =>
        h.call(method, path(h.ws.a, rest), { as: h.users.editor, body });

      const claims = await Promise.all(
        ["One", "Two"].map((name) =>
          call("POST", "/projects", { key: "RACE", name, statuses: [] }),
        ),
      );
      expect(claims.map((claim) => claim.status).sort()).toEqual([200, 409]);

      const names = ["Inbox", "Next", "Doing", "Shipped"];
      const created = await Promise.all(
        names.map((name) => call("POST", "/statuses", { project: "RACE", name, category: "todo" })),
      );
      expect(created.map((response) => response.status)).toEqual([200, 200, 200, 200]);
      const projects = z
        .object({
          projects: z.array(z.object({ statuses: z.array(z.object({ name: z.string() })) })),
        })
        .parse(await ok(h, "GET", "/projects"));
      const statusNames = projects.projects.flatMap((project) => project.statuses);
      expect(statusNames.map((status) => status.name).sort()).toEqual([...names].sort());

      const tooMany = Array.from({ length: WORK_LIMITS.statusesPerProject }, (_, index) => ({
        name: `Step ${index}`,
        category: "todo",
      }));
      const overflow = await h.fetch(
        path(h.ws.a, "/imports/work"),
        importRequest([{ type: "project", key: "RACE", name: "Race", statuses: tooMany }]),
        h.users.editor,
      );
      expect(overflow.status).toBe(422);
      expect(await ok(h, "GET", "/projects")).toMatchObject({ projects: [{ key: "RACE" }] });

      await ok(h, "POST", "/tasks", { tasks: [{ project: "RACE", title: "Write migration" }] });
      expect(await ok(h, "GET", "/search?text=migration")).toMatchObject({
        hits: [{ key: "RACE-1", title: "Write migration" }],
      });
    });
  });

  test("an assignee must be a member of the workspace; me is the caller", async () => {
    await withHost({ apps }, async (h) => {
      expect((await install(h, h.ws.a, APP, { grant: GRANT })).status).toBe(201);
      await setUpProject(h);
      const refused = async (method: string, rest: string, body: unknown) => {
        const result = await h.call(method, path(h.ws.a, rest), { as: h.users.editor, body });
        expect(result.status).toBe(422);
        expect(JSON.stringify(result.body)).toContain("is not a member of this workspace");
        return issuePaths(result);
      };

      const created = keysBody.parse(
        await ok(h, "POST", "/tasks", {
          tasks: [
            { project: "PRS", title: "Mine", assignee: "me" },
            { project: "PRS", title: "Theirs", assignee: h.users.viewer },
          ],
        }),
      );
      expect(await ok(h, "GET", "/tasks/PRS-1")).toMatchObject({
        task: { assignee: h.users.editor },
      });
      expect(await ok(h, "GET", "/tasks/PRS-2")).toMatchObject({
        task: { assignee: h.users.viewer },
      });

      const strangers = [
        { project: "PRS", title: "Nobody", assignee: "no-such-user" },
        { project: "PRS", title: "Other workspace", assignee: h.users.outsider },
      ];
      expect(await refused("POST", "/tasks", { tasks: strangers })).toEqual([
        "tasks.0.assignee",
        "tasks.1.assignee",
      ]);
      const patch = { keys: created.keys, patch: { assignee: h.users.outsider } };
      expect(await refused("PATCH", "/tasks", patch)).toEqual(["patch.assignee"]);
      expect(await ok(h, "GET", "/tasks/PRS-2")).toMatchObject({
        task: { assignee: h.users.viewer },
      });

      const items = exported.parse(await ok(h, "GET", "/exports/work")).items;
      const reassigned = items.map((item) =>
        item.type === TRANSFER_TYPE.task ? { ...item, assignee: h.users.outsider } : item,
      );
      const imported = await importAs(h, h.ws.a, h.users.editor, reassigned);
      expect(imported.status).toBe(422);
      const taskPaths = items.flatMap((item, index) =>
        item.type === TRANSFER_TYPE.task ? [`items.${index}.assignee`] : [],
      );
      expect(issuePaths(imported)).toEqual(taskPaths);
      expect(await ok(h, "GET", "/tasks/PRS-1")).toMatchObject({
        task: { assignee: h.users.editor },
      });
    });
  });

  test("uninstall keeps the data frozen and out of reach; reinstall brings it back", async () => {
    await withMcp({ apps }, async (h) => {
      expect((await install(h, h.ws.a, APP, { grant: GRANT })).status).toBe(201);
      await setUpProject(h);
      await ok(h, "POST", "/tasks", { tasks: [{ project: "PRS", title: "Keep me" }] });
      const { key } = await h.connect(h.ws.a, h.users.editor);
      const workTools = async () =>
        (await toolNames(h, key)).filter((name) => name.startsWith(`${APP}_`));
      expect(await workTools()).not.toEqual([]);
      const before = await storedCollections(h, h.ws.a);
      const { milestones, projectKeys, projects, tasks } = COLLECTIONS;
      expect(before).toEqual([milestones, projectKeys, projects, tasks].sort());

      const installation = workspacePath(h.ws.a, `/installations/${APP}`);
      const removed = await h.call("DELETE", installation, { as: h.users.owner });
      expect(removed.status).toBe(204);
      expect(h.audit.events.map((event) => event.action)).toContain(
        MINI_APP_AUDIT_ACTIONS.uninstalled,
      );
      const gone = await h.call("GET", path(h.ws.a, "/tasks/PRS-1"), { as: h.users.editor });
      expect(gone.status).toBe(404);
      expect(await workTools()).toEqual([]);
      expect(await storedCollections(h, h.ws.a)).toEqual(before);

      expect((await install(h, h.ws.a, APP, { grant: GRANT })).status).toBe(201);
      expect(await ok(h, "GET", "/tasks/PRS-1")).toMatchObject({
        task: { key: "PRS-1", title: "Keep me" },
      });
    });
  });

  test("a new project gets one editable status per category unless it names its own", async () => {
    await withHost({ apps }, async (h) => {
      expect((await install(h, h.ws.a, APP, { grant: GRANT })).status).toBe(201);
      const created = projectBody.parse(
        await ok(h, "POST", "/projects", { key: "HOME", name: "Home" }),
      );
      expect(created.project.statuses.map((status) => status.category)).toEqual([
        ...STATUS_CATEGORIES,
      ]);
      expect(await ok(h, "POST", "/captured_tasks", { title: "Fix the boiler" })).toEqual({
        key: "HOME-1",
        project: "HOME",
        status: DEFAULT_STATUS_NAME.backlog,
      });
      expect(await ok(h, "GET", "/search?text=boiler")).toMatchObject({
        hits: [{ key: "HOME-1", title: "Fix the boiler" }],
      });
      const renamed = projectBody.parse(
        await ok(h, "PATCH", `/statuses/${DEFAULT_STATUS_NAME.backlog}`, {
          project: "HOME",
          name: "Someday",
        }),
      );
      expect(renamed.project.statuses[0]).toEqual({
        name: "Someday",
        category: STATUS_CATEGORY.backlog,
      });

      const own = [
        { name: "Open", category: "todo" },
        { name: "Closed", category: "done" },
      ];
      const chosen = projectBody.parse(
        await ok(h, "POST", "/projects", { key: "OWN", name: "Own", statuses: own }),
      );
      expect(chosen.project.statuses).toEqual(own);
    });
  });
});

/** The host refuses an import request without a content length, as a real client always sends one. */
function importRequest(items: readonly unknown[]): RequestInit {
  const body = JSON.stringify({ items });
  const headers = {
    "content-type": "application/json",
    "content-length": String(new TextEncoder().encode(body).length),
  };
  return { method: "POST", headers, body };
}

async function importAs(
  h: HostHarness,
  workspaceId: string,
  userId: string,
  items: readonly unknown[],
): Promise<HttpResult> {
  const response = await h.fetch(path(workspaceId, "/imports/work"), importRequest(items), userId);
  return { status: response.status, body: await response.json(), requestId: null };
}

async function importIntoB(h: HostHarness, items: readonly WorkItem[]): Promise<unknown> {
  const response = await h.fetch(
    path(h.ws.b, "/imports/work"),
    importRequest(items),
    h.users.outsider,
  );
  expect(response.status).toBe(200);
  return response.json();
}

function bulkTitle(index: number): string {
  return `Agent filed task number ${index} from the plan page`;
}
