import type { HostDbExecutor } from "@khizana/db/host";
import { organization, user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeRecordStoreContract } from "../testing/record-store.contract";
import { createDrizzleRecords } from "./drizzle-records";

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "records probe", email: `${id}@example.test` });
  return id;
}

async function insertWorkspace(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

describeRecordStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      records: createDrizzleRecords(exec),
      members: async () => ({
        workspaceA: await insertWorkspace(exec),
        workspaceB: await insertWorkspace(exec),
        alice: await insertUser(exec),
        bob: await insertUser(exec),
      }),
    }),
  ),
);
