import type { HostDbExecutor } from "@khizana/db/host";
import { user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeSpendStoreContract } from "../testing/spend-store.contract";
import { createDrizzleSpend } from "./drizzle-spend";

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "spend probe", email: `${id}@example.test` });
  return id;
}

describeSpendStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      spend: createDrizzleSpend(exec),
      users: async () => ({ alice: await insertUser(exec), bob: await insertUser(exec) }),
    }),
  ),
);
