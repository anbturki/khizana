import { describe, expect, test } from "bun:test";
import type { KeysetCursor } from "@anbase/db";
import type { HostDbExecutor } from "@khizana/db/host";
import { organization } from "@khizana/db/schemas";
import { createDrizzleInstallationRepository } from "../../mini-apps/adapters/drizzle-installations";
import type { Installation, NewInstallation } from "../../mini-apps/core/repositories";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { workspaces } from "../../shared/testing/workspaces";
import { createDrizzleInstalledApps } from "./drizzle-installed-apps";

const APP = "fixture";
const OTHER_APP = "other";
const GRANTED_AT = new Date("2026-09-28T10:00:00.000Z");
const PAGE_SIZE = 2;

function newInstallation(
  workspaceId: string,
  status: NewInstallation["status"],
  app = APP,
): NewInstallation {
  return {
    workspaceId,
    app,
    status,
    audience: "all_members",
    activationPolicy: "opt_in",
    settings: {},
    grantedPermissions: ["references.read"],
    grantedForVersion: "1.0.0",
    grantedBy: "user-1",
    grantedAt: GRANTED_AT,
    installedVersion: "1.0.0",
    installedBy: "user-1",
    statusChangedAt: GRANTED_AT,
  };
}

async function insertWorkspace(exec: HostDbExecutor, id: string): Promise<void> {
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: GRANTED_AT });
}

async function listEvery(exec: HostDbExecutor, apps: readonly string[]): Promise<Installation[]> {
  const port = createDrizzleInstalledApps(exec);
  const rows: Installation[] = [];
  let after: KeysetCursor<string> | null = null;
  do {
    const page = await port.listInstalled(apps, { after, limit: PAGE_SIZE });
    expect(page.items.length).toBeLessThanOrEqual(PAGE_SIZE);
    rows.push(...page.items);
    after = page.next;
  } while (after !== null);
  return rows;
}

describe("drizzle installed apps", () => {
  test("lists installed apps and leaves disabled ones out", async () => {
    await inRolledBackTransaction(async (exec) => {
      const live = workspaces();
      await insertWorkspace(exec, live.a);
      await insertWorkspace(exec, live.b);
      const installations = createDrizzleInstallationRepository(exec);
      const kept = await installations.insert(newInstallation(live.a, "installed"));
      await installations.insert(newInstallation(live.b, "disabled"));

      const listed = await listEvery(exec, [APP]);

      expect(listed.filter((row) => [live.a, live.b].includes(row.workspaceId))).toEqual([kept]);
    });
  });

  test("pages through every installation once, by workspace then app", async () => {
    await inRolledBackTransaction(async (exec) => {
      const ids = [workspaces().a, workspaces().a, workspaces().a];
      const installations = createDrizzleInstallationRepository(exec);
      for (const id of ids) {
        await insertWorkspace(exec, id);
        await installations.insert(newInstallation(id, "installed"));
        await installations.insert(newInstallation(id, "installed", OTHER_APP));
      }

      const listed = await listEvery(exec, [APP, OTHER_APP]);

      const ours = listed
        .filter((row) => ids.includes(row.workspaceId))
        .map((row) => [row.workspaceId, row.app]);
      const expected = [...ids].sort().flatMap((id) => [
        [id, APP],
        [id, OTHER_APP],
      ]);
      expect(ours).toEqual(expected);
    });
  });
});
