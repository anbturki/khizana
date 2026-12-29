import type { HostDbExecutor } from "@khizana/db/host";
import { organization, user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeImportRunStoreContract } from "../testing/import-run-store.contract";
import { createDrizzleImportRuns } from "./drizzle-import-runs";

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "import probe", email: `${id}@example.test` });
  return id;
}

async function insertWorkspace(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

describeImportRunStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      runs: createDrizzleImportRuns(exec),
      context: async () => ({
        workspaceId: await insertWorkspace(exec),
        userId: await insertUser(exec),
      }),
    }),
  ),
);
