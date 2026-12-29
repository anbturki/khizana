import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/host-sdk";
import { z } from "zod";
import { PAGE_TOOL_NAMES } from "../modules/mcp/adapters/tools/page-tool-names";
import { type McpHarness, withMcp } from "../modules/mcp/testing/mcp-harness";
import { callTool, structured } from "../modules/mcp/testing/wire-schemas";
import { FIRST_PARTY_MINI_APPS } from "./first-party-mini-apps";
import { install } from "./testing/host-harness";

const APP = "work";
const apps = [FIRST_PARTY_MINI_APPS.work];
const GRANT: readonly HostPermission[] = [
  "records.write",
  "search.write",
  "references.read",
  "references.write",
  "events.publish",
  "spaces.write",
];
const TOOL = {
  createProject: "work_create_project",
  listProjects: "work_list_projects",
  addSpace: "work_add_project_space",
  removeSpace: "work_remove_project_space",
  deleteProject: "work_delete_project",
} as const;

const space = z.object({ id: z.string(), name: z.string(), rootPageId: z.string() });
const created = z.object({
  project: z.object({ key: z.string(), spaces: z.array(space) }),
  keys: z.array(z.string()),
});
const listed = z.object({
  projects: z.array(z.object({ key: z.string(), spaces: z.array(space) })),
});
const spaceList = z.object({ items: z.array(z.object({ id: z.string() })) });

async function connect(h: McpHarness, grant: readonly HostPermission[] = GRANT) {
  expect((await install(h, h.ws.a, APP, { grant })).status).toBe(201);
  return (await h.connect(h.ws.a, h.users.editor)).key;
}

describe("work projects own spaces", () => {
  test("one call sets up a project with spaces and tasks; delete trashes the spaces", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connect(h);
      const made = structured(
        await callTool(h, key, TOOL.createProject, {
          key: "TST",
          name: "Test project",
          spaces: [{ name: "Tech" }, { name: "Sales" }],
          tasks: [{ title: "Write the plan" }, { title: "Pick the stack" }],
        }),
        created,
      );
      expect(made.keys).toEqual(["TST-1", "TST-2"]);
      expect(made.project.spaces.map((s) => s.name)).toEqual(["Tech", "Sales"]);

      const spaces = (names: string[]) => names.map((name) => expect.objectContaining({ name }));
      const platform = structured(await callTool(h, key, PAGE_TOOL_NAMES.listSpaces), spaceList);
      expect(platform.items.map((s) => s.id)).toEqual(
        expect.arrayContaining(made.project.spaces.map((s) => s.id)),
      );
      const projects = structured(await callTool(h, key, TOOL.listProjects), listed).projects;
      expect(projects[0]?.spaces).toEqual(spaces(["Tech", "Sales"]));

      const added = await callTool(h, key, TOOL.addSpace, { project: "TST", name: "Ops" });
      const ops = structured(added, z.object({ space })).space;
      const removed = await callTool(h, key, TOOL.removeSpace, {
        project: "TST",
        space: ops.id,
        confirm: true,
      });
      expect(structured(removed, z.object({ removed: z.boolean() })).removed).toBe(true);

      const deleted = await callTool(h, key, TOOL.deleteProject, { project: "TST", confirm: true });
      expect(structured(deleted, z.object({ spacesTrashed: z.number() })).spacesTrashed).toBe(2);
      const after = structured(await callTool(h, key, PAGE_TOOL_NAMES.listSpaces), spaceList);
      expect(after.items).toEqual([]);
    });
  });

  test("without the spaces permission a create with spaces stores nothing", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connect(
        h,
        GRANT.filter((permission) => permission !== "spaces.write"),
      );
      const refused = await callTool(h, key, TOOL.createProject, {
        key: "TST",
        name: "Test project",
        spaces: [{ name: "Tech" }],
      });
      expect(refused.isError).toBe(true);
      const projects = structured(await callTool(h, key, TOOL.listProjects), listed).projects;
      expect(projects).toEqual([]);
    });
  });

  test("a project cannot remove a space it does not own", async () => {
    await withMcp({ apps }, async (h) => {
      const key = await connect(h);
      await callTool(h, key, TOOL.createProject, { key: "TST", name: "Test project" });
      const mine = structured(
        await callTool(h, key, PAGE_TOOL_NAMES.createSpace, { name: "Mine" }),
        space,
      );
      const refused = await callTool(h, key, TOOL.removeSpace, {
        project: "TST",
        space: mine.id,
        confirm: true,
      });
      expect(refused.isError).toBe(true);
      const after = structured(await callTool(h, key, PAGE_TOOL_NAMES.listSpaces), spaceList);
      expect(after.items.map((s) => s.id)).toContain(mine.id);
    });
  });
});
