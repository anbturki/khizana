import { describe, expect, test } from "bun:test";
import { database, organization } from "@khizana/db";
import { type HostDbExecutor, miniAppInstallation } from "@khizana/db/host";
import { eq } from "drizzle-orm";
import { createMemoryUnitOfWork } from "./testing/memory-unit-of-work";
import { createDrizzleUnitOfWork } from "./unit-of-work";

const uow = createDrizzleUnitOfWork(database.db, (exec: HostDbExecutor) => ({ exec }));

class Abort extends Error {}

async function insertInstallation(exec: HostDbExecutor, workspaceId: string): Promise<void> {
  const now = new Date();
  await exec.insert(miniAppInstallation).values({
    workspaceId,
    app: "fixture",
    status: "installed",
    audience: "all_members",
    activationPolicy: "default_on",
    settings: {},
    grantedPermissions: ["references.read"],
    grantedForVersion: "1.0.0",
    grantedBy: "user-uow",
    grantedAt: now,
    installedVersion: "1.0.0",
    installedBy: "user-uow",
    statusChangedAt: now,
  });
}

async function createWorkspace(): Promise<string> {
  const id = crypto.randomUUID();
  await database.db
    .insert(organization)
    .values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

async function removeWorkspace(id: string): Promise<void> {
  await database.db.delete(organization).where(eq(organization.id, id));
}

async function installationCount(workspaceId: string): Promise<number> {
  return database.db.$count(miniAppInstallation, eq(miniAppInstallation.workspaceId, workspaceId));
}

describe("drizzle unit of work", () => {
  test("every statement of one run shares a transaction", async () => {
    const setting = await uow.run(async ({ exec }) => {
      await exec.execute("select set_config('khizana.uow_probe', 'inside', true)");
      const rows = await exec.execute("select current_setting('khizana.uow_probe', true) as value");
      return rows[0]?.value;
    });
    expect(setting).toBe("inside");
  });

  test("a completed run commits", async () => {
    const workspaceId = await createWorkspace();
    try {
      await uow.run(({ exec }) => insertInstallation(exec, workspaceId));
      expect(await installationCount(workspaceId)).toBe(1);
    } finally {
      await removeWorkspace(workspaceId);
    }
  });

  test("a run that throws rolls back and rethrows", async () => {
    const workspaceId = await createWorkspace();
    try {
      const run = uow.run(async ({ exec }) => {
        await insertInstallation(exec, workspaceId);
        throw new Abort();
      });
      await expect(run).rejects.toBeInstanceOf(Abort);
      expect(await installationCount(workspaceId)).toBe(0);
    } finally {
      await removeWorkspace(workspaceId);
    }
  });
});

describe("memory unit of work", () => {
  test("runs commit effects only when the work completes", async () => {
    const applied: string[] = [];
    const memory = createMemoryUnitOfWork((tx) => ({
      write: (value: string) => tx.onCommit(() => applied.push(value)),
    }));

    await memory.run(async ({ write }) => write("kept"));
    const failing = memory.run(async ({ write }) => {
      write("dropped");
      throw new Abort();
    });
    await expect(failing).rejects.toBeInstanceOf(Abort);

    expect(applied).toEqual(["kept"]);
    expect({ committed: memory.committed, rolledBack: memory.rolledBack }).toEqual({
      committed: 1,
      rolledBack: 1,
    });
  });
});
