import type { HostDbExecutor } from "@khizana/db/host";
import { user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeTelegramLinkStoreContract } from "../testing/telegram-link-store.contract";
import {
  createDrizzleLinkedTelegramChats,
  createDrizzleTelegramLinks,
} from "./drizzle-telegram-links";

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "telegram probe", email: `${id}@example.test` });
  return id;
}

describeTelegramLinkStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      links: createDrizzleTelegramLinks(exec),
      linkedChats: createDrizzleLinkedTelegramChats(exec),
      users: async () => ({ alice: await insertUser(exec), bob: await insertUser(exec) }),
    }),
  ),
);
