import { createKeysetCursorCodec } from "@anbase/db";
import type { HostDbExecutor } from "@khizana/db/host";
import { organization, user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeNotificationStoreContract } from "../core/notification-store.contract";
import { testCursorKey } from "../testing/test-keys";
import {
  createDrizzleNotificationInbox,
  createDrizzleNotificationSettings,
} from "./drizzle-notifications";

const cursors = createKeysetCursorCodec(testCursorKey());

async function insertWorkspace(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "notify probe", email: `${id}@example.test` });
  return id;
}

describeNotificationStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      inbox: createDrizzleNotificationInbox(exec, { cursors }),
      settings: createDrizzleNotificationSettings(exec),
      decodeCursor: (raw) => cursors.decode(raw, String),
      seed: async () => ({
        a: await insertWorkspace(exec),
        b: await insertWorkspace(exec),
        alice: await insertUser(exec),
        bob: await insertUser(exec),
      }),
    }),
  ),
);
