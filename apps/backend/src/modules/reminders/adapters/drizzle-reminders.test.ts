import type { HostDbExecutor } from "@khizana/db/host";
import { organization, user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeReminderStoreContract } from "../testing/reminder-store.contract";
import { createDrizzleReminders } from "./drizzle-reminders";

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "reminder probe", email: `${id}@example.test` });
  return id;
}

async function insertWorkspace(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

describeReminderStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      reminders: createDrizzleReminders(exec),
      members: async () => ({
        workspaceId: await insertWorkspace(exec),
        alice: await insertUser(exec),
        bob: await insertUser(exec),
      }),
    }),
  ),
);
