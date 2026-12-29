import { describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError } from "@anbase/errors";
import { inRolledBackTransaction, seedWorkspaces } from "../../shared/testing/host-database";
import type { NewInstallation } from "../core/repositories";
import { createDrizzleInstallationRepository } from "./drizzle-installations";

const APP = "fixture";
const OTHER_APP = "other";
const GRANTED_AT = new Date("2026-09-24T10:00:00.123Z");

function newInstallation(workspaceId: string, app: string = APP): NewInstallation {
  return {
    workspaceId,
    app,
    status: "installed",
    audience: "all_members",
    activationPolicy: "opt_in",
    settings: { greeting: "hi" },
    grantedPermissions: ["references.read"],
    grantedForVersion: "1.0.0",
    grantedBy: "user-1",
    grantedAt: GRANTED_AT,
    installedVersion: "1.0.0",
    installedBy: "user-1",
    statusChangedAt: GRANTED_AT,
  };
}

describe("drizzle installation repository", () => {
  test("inserts and finds an installation with every field round-tripped", async () => {
    await inRolledBackTransaction(async (exec) => {
      const installations = createDrizzleInstallationRepository(exec);
      const { a } = await seedWorkspaces(exec);
      const inserted = await installations.insert(newInstallation(a));

      expect(inserted).toMatchObject(newInstallation(a));
      expect(inserted.id).toBeString();
      expect(await installations.find(a, APP)).toEqual(inserted);
      expect(await installations.find(a, OTHER_APP)).toBeNull();
    });
  });

  test("a second installation of the app in the workspace conflicts", async () => {
    await inRolledBackTransaction(async (exec) => {
      const installations = createDrizzleInstallationRepository(exec);
      const { a } = await seedWorkspaces(exec);
      await installations.insert(newInstallation(a));
      await expect(installations.insert(newInstallation(a))).rejects.toBeInstanceOf(ConflictError);
    });
  });

  test("lists one workspace's installations by app", async () => {
    await inRolledBackTransaction(async (exec) => {
      const installations = createDrizzleInstallationRepository(exec);
      const { a, b } = await seedWorkspaces(exec);
      await installations.insert(newInstallation(a, OTHER_APP));
      await installations.insert(newInstallation(a));
      await installations.insert(newInstallation(b));

      const listed = await installations.listByWorkspace(a);

      expect(listed.map((row) => row.app)).toEqual([APP, OTHER_APP]);
      expect(listed.every((row) => row.workspaceId === a)).toBe(true);
    });
  });

  test("updates the given fields only", async () => {
    await inRolledBackTransaction(async (exec) => {
      const installations = createDrizzleInstallationRepository(exec);
      const { a } = await seedWorkspaces(exec);
      const inserted = await installations.insert(newInstallation(a));

      const updated = await installations.update(a, APP, {
        status: "disabled",
        grantedPermissions: ["references.read", "search.write"],
      });

      expect(updated).toMatchObject({
        ...newInstallation(a),
        id: inserted.id,
        status: "disabled",
        grantedPermissions: ["references.read", "search.write"],
      });
      expect(await installations.find(a, APP)).toEqual(updated);
    });
  });

  test("never reads or changes another workspace's installation", async () => {
    await inRolledBackTransaction(async (exec) => {
      const installations = createDrizzleInstallationRepository(exec);
      const { a, b } = await seedWorkspaces(exec);
      const inA = await installations.insert(newInstallation(a));

      expect(await installations.find(a, APP)).toEqual(inA);
      expect(await installations.find(b, APP)).toBeNull();
      expect(await installations.listByWorkspace(b)).toEqual([]);
      const update = installations.update(b, APP, { status: "disabled" });
      await expect(update).rejects.toBeInstanceOf(NotFoundError);
      expect(await installations.find(a, APP)).toEqual(inA);
    });
  });
});
