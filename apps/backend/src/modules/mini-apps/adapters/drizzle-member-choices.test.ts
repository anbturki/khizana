import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import type { HostDbExecutor } from "@khizana/db/host";
import { user } from "@khizana/db/schemas";
import { inRolledBackTransaction, seedWorkspaces } from "../../shared/testing/host-database";
import { createDrizzleInstallationRepository } from "./drizzle-installations";
import { createDrizzleMemberChoiceRepository } from "./drizzle-member-choices";

const APP = "fixture";
const OTHER_APP = "other";
const NOW = new Date("2026-09-24T10:00:00.000Z");

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "choice probe", email: `${id}@example.test` });
  return id;
}

async function install(exec: HostDbExecutor, workspaceId: string, app: string): Promise<void> {
  await createDrizzleInstallationRepository(exec).insert({
    workspaceId,
    app,
    status: "installed",
    audience: "all_members",
    activationPolicy: "default_on",
    settings: {},
    grantedPermissions: [],
    grantedForVersion: "1.0.0",
    grantedBy: "user-1",
    grantedAt: NOW,
    installedVersion: "1.0.0",
    installedBy: "user-1",
    statusChangedAt: NOW,
  });
}

describe("drizzle member choice repository", () => {
  test("stores a choice and replaces it on the next upsert", async () => {
    await inRolledBackTransaction(async (exec) => {
      const choices = createDrizzleMemberChoiceRepository(exec);
      const { a } = await seedWorkspaces(exec);
      const userId = await insertUser(exec);
      await install(exec, a, APP);

      expect(await choices.find(a, APP, userId)).toBeNull();
      await choices.upsert(a, APP, userId, "hidden");
      expect(await choices.find(a, APP, userId)).toBe("hidden");
      await choices.upsert(a, APP, userId, "shown");
      expect(await choices.find(a, APP, userId)).toBe("shown");
    });
  });

  test("lists one member's choices in one workspace by app", async () => {
    await inRolledBackTransaction(async (exec) => {
      const choices = createDrizzleMemberChoiceRepository(exec);
      const { a, b } = await seedWorkspaces(exec);
      const member = await insertUser(exec);
      const otherMember = await insertUser(exec);
      await install(exec, a, APP);
      await install(exec, a, OTHER_APP);
      await install(exec, b, APP);
      await choices.upsert(a, APP, member, "hidden");
      await choices.upsert(a, OTHER_APP, member, "shown");
      await choices.upsert(a, APP, otherMember, "shown");
      await choices.upsert(b, APP, member, "shown");

      const listed = await choices.listForUser(a, member);

      expect([...listed].sort()).toEqual([
        [APP, "hidden"],
        [OTHER_APP, "shown"],
      ]);
    });
  });

  test("never reads another workspace's choice", async () => {
    await inRolledBackTransaction(async (exec) => {
      const choices = createDrizzleMemberChoiceRepository(exec);
      const { a, b } = await seedWorkspaces(exec);
      const userId = await insertUser(exec);
      await install(exec, a, APP);
      await choices.upsert(a, APP, userId, "hidden");

      expect(await choices.find(a, APP, userId)).toBe("hidden");
      expect(await choices.find(b, APP, userId)).toBeNull();
      expect((await choices.listForUser(b, userId)).size).toBe(0);
    });
  });

  test("a choice for an app not installed in that workspace is not found", async () => {
    await inRolledBackTransaction(async (exec) => {
      const choices = createDrizzleMemberChoiceRepository(exec);
      const { a, b } = await seedWorkspaces(exec);
      const userId = await insertUser(exec);
      await install(exec, a, APP);

      const attempt = choices.upsert(b, APP, userId, "hidden");
      await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
