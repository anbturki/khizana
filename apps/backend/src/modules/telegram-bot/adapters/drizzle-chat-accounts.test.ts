import { describe, expect, test } from "bun:test";
import type { HostDbExecutor } from "@khizana/db/host";
import { telegramLink } from "@khizana/db/host";
import { user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { createDrizzleChatAccounts } from "./drizzle-chat-accounts";

const LONG_NAME_CHARS = 200;
const DISPLAY_NAME_MAX_CHARS = 64;

async function insertUser(exec: HostDbExecutor, name: string): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name, email: `${id}@example.test`, emailVerified: true });
  return id;
}

async function link(exec: HostDbExecutor, userId: string, chatId: string): Promise<void> {
  await exec.insert(telegramLink).values({
    userId,
    chatId,
    telegramUserId: chatId,
    username: null,
    linkedAt: new Date(),
  });
}

function chatId(): string {
  return String(Math.floor(Math.random() * 1e12));
}

describe("Drizzle chat accounts", () => {
  test("finds the account a chat is linked to, by name and never by email", async () => {
    await inRolledBackTransaction(async (exec) => {
      const userId = await insertUser(exec, "  Sam Example ");
      const chat = chatId();
      await link(exec, userId, chat);
      const accounts = createDrizzleChatAccounts(exec);

      expect(await accounts.forChat(chat)).toEqual({ userId, displayName: "Sam Example" });
      expect(await accounts.forUser(userId)).toEqual({ userId, displayName: "Sam Example" });
      expect(await accounts.forChat(chatId())).toBeNull();
      expect(await accounts.forUser(crypto.randomUUID())).toBeNull();
    });
  });

  test("a blank name is null and a long one is cut", async () => {
    await inRolledBackTransaction(async (exec) => {
      const blank = await insertUser(exec, "   ");
      const long = await insertUser(exec, "n".repeat(LONG_NAME_CHARS));
      const accounts = createDrizzleChatAccounts(exec);

      expect((await accounts.forUser(blank))?.displayName).toBeNull();
      expect((await accounts.forUser(long))?.displayName).toHaveLength(DISPLAY_NAME_MAX_CHARS);
    });
  });
});
