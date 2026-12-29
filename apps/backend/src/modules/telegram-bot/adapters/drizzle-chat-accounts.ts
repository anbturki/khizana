import { type HostDbExecutor, telegramLink } from "@khizana/db/host";
import { user } from "@khizana/db/schemas";
import { eq } from "drizzle-orm";
import { truncate } from "../../notify/adapters/telegram-sender";
import type { ChatAccount, ChatAccounts } from "../application/bot-ports";

const DISPLAY_NAME_MAX_CHARS = 64;

interface AccountRow {
  readonly userId: string;
  readonly name: string;
}

function toAccount(row: AccountRow | undefined): ChatAccount | null {
  if (row === undefined) return null;
  const name = row.name.trim();
  const displayName = name === "" ? null : truncate(name, DISPLAY_NAME_MAX_CHARS);
  return { userId: row.userId, displayName };
}

/** Names only, never the email address: the chat may not be the member's own. */
export function createDrizzleChatAccounts(exec: HostDbExecutor): ChatAccounts {
  const columns = { userId: user.id, name: user.name };
  return {
    async forChat(chatId) {
      const [row] = await exec
        .select(columns)
        .from(telegramLink)
        .innerJoin(user, eq(user.id, telegramLink.userId))
        .where(eq(telegramLink.chatId, chatId))
        .limit(1);
      return toAccount(row);
    },

    async forUser(userId) {
      const [row] = await exec.select(columns).from(user).where(eq(user.id, userId)).limit(1);
      return toAccount(row);
    },
  };
}
