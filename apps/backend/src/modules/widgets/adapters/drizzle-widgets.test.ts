import { describe, expect, test } from "bun:test";
import type { HostDbExecutor } from "@khizana/db/host";
import { member, organization, user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeWidgetStoreContract } from "../testing/widget-store.contract";
import { createDrizzleMemberHomes, createDrizzleWidgets } from "./drizzle-widgets";

async function insertWorkspace(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

async function insertMember(exec: HostDbExecutor, workspaceId: string): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "widget probe", email: `${id}@example.test` });
  await exec.insert(member).values({
    id: crypto.randomUUID(),
    organizationId: workspaceId,
    userId: id,
    role: "member",
    createdAt: new Date(),
  });
  return id;
}

describeWidgetStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      widgets: createDrizzleWidgets(exec),
      workspace: () => insertWorkspace(exec),
      member: (workspaceId) => insertMember(exec, workspaceId),
    }),
  ),
);

describe("postgres member homes", () => {
  test("removing a member's home deletes only their rows in that workspace", async () => {
    await inRolledBackTransaction(async (exec) => {
      const widgets = createDrizzleWidgets(exec);
      const ws = await insertWorkspace(exec);
      const other = await insertWorkspace(exec);
      const leaving = await insertMember(exec, ws);
      const staying = await insertMember(exec, ws);
      const row = (workspaceId: string, memberId: string) => ({
        id: crypto.randomUUID(),
        workspaceId,
        memberId,
        kind: "host_card" as const,
        app: "platform",
        widgetKey: "greeting",
        ref: null,
        size: "m" as const,
        position: 0,
      });
      await widgets.insertWidgets([row(ws, leaving), row(ws, staying), row(other, leaving)]);
      const homes = [
        [ws, leaving],
        [ws, staying],
        [other, leaving],
      ] as const;
      for (const [workspaceId, memberId] of homes) {
        await widgets.markInitialized(workspaceId, memberId, new Date());
      }
      await createDrizzleMemberHomes(exec).removeHome(ws, leaving);
      expect(await widgets.listLayout(ws, leaving)).toEqual([]);
      expect(await widgets.isInitialized(ws, leaving)).toBe(false);
      expect(await widgets.listLayout(ws, staying)).toHaveLength(1);
      expect(await widgets.isInitialized(ws, staying)).toBe(true);
      expect(await widgets.listLayout(other, leaving)).toHaveLength(1);
      expect(await widgets.isInitialized(other, leaving)).toBe(true);
    });
  });
});
