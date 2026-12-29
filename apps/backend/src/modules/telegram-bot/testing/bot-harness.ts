import { createLogger } from "@anbase/logger";
import { memoryRateLimiter } from "@anbase/rate-limit";
import type { TelegramChat } from "../../identity-links/application/telegram-link-store";
import {
  CHATS,
  createTelegramLinkHarness,
  type TelegramLinkHarness,
} from "../../identity-links/testing/telegram-link-harness";
import {
  createRateWindowSeenUpdates,
  SEEN_UPDATE_WINDOW,
} from "../adapters/rate-window-seen-updates";
import {
  createTelegramCommandRouter,
  type TelegramCommandRouter,
} from "../application/command-router";
import type { InboundUpdate, MessageEntity } from "../application/inbound-update";
import {
  createFakeOperationCommands,
  createMemoryChatAccounts,
  createRecordingReplies,
  type FakeOperationCommands,
  type RecordingReplies,
} from "./bot-fakes";

export const ACCOUNTS = { alice: "user-alice", bob: "user-bob" } as const;
export const DISPLAY_NAMES: Readonly<Record<string, string>> = {
  [ACCOUNTS.alice]: "Alice Example",
  [ACCOUNTS.bob]: "Bob Example",
};
export const BOT_REQUEST_ID = "req-bot";
const COMMAND_PREFIX = "/";
const WHITESPACE = /\s/;
const FIRST_UPDATE_ID = 500;

export interface MessageOptions {
  readonly chat?: TelegramChat;
  readonly chatType?: string;
  readonly updateId?: number;
  /** Telegram leaves `from` out for some messages. */
  readonly anonymous?: boolean;
}

export interface BotHarness {
  readonly links: TelegramLinkHarness;
  readonly router: TelegramCommandRouter;
  readonly replies: RecordingReplies;
  readonly commands: FakeOperationCommands;
  readonly logLines: readonly string[];
  /** A message as Telegram sends it: a leading command carries its `bot_command` entity. */
  message(text: string | null, options?: MessageOptions): InboundUpdate;
  issueCode(userId: string): Promise<string>;
}

function leadingCommand(text: string | null): MessageEntity[] {
  if (text === null || !text.startsWith(COMMAND_PREFIX)) return [];
  const end = text.search(WHITESPACE);
  const length = end === -1 ? text.length : end;
  return [{ type: "bot_command", offset: 0, length }];
}

export function createBotHarness(): BotHarness {
  const links = createTelegramLinkHarness();
  const replies = createRecordingReplies();
  const commands = createFakeOperationCommands();
  const logLines: string[] = [];
  const logger = createLogger({
    name: "telegram-bot-test",
    level: "debug",
    destination: { write: (line: string) => logLines.push(line) },
  });
  const router = createTelegramCommandRouter({
    telegramLinks: links.useCases,
    accounts: createMemoryChatAccounts(links.store.links, DISPLAY_NAMES),
    replies,
    seen: createRateWindowSeenUpdates(memoryRateLimiter(SEEN_UPDATE_WINDOW)),
    commands,
    logger,
  });
  let nextUpdateId = FIRST_UPDATE_ID;

  return {
    links,
    router,
    replies,
    commands,
    logLines,
    message(text, options = {}) {
      const chat = options.chat ?? CHATS.alice;
      const sender = { telegramUserId: chat.telegramUserId, username: chat.username };
      nextUpdateId += 1;
      return {
        updateId: options.updateId ?? nextUpdateId,
        message: {
          chatId: chat.chatId,
          chatType: options.chatType ?? "private",
          sender: options.anonymous === true ? null : sender,
          text,
          entities: leadingCommand(text),
        },
      };
    },
    async issueCode(userId) {
      return (await links.useCases.issueCode(links.caller(userId))).code;
    },
  };
}
