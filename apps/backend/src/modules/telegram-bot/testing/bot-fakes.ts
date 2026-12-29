import type { TelegramLinkRepository } from "../../identity-links/application/telegram-link-store";
import type { ChatAccount, ChatAccounts, ChatReplies } from "../application/bot-ports";
import type { CommandHelp } from "../application/bot-replies";
import type {
  CommandRequest,
  CommandRun,
  OperationCommands,
} from "../application/operation-commands";

export interface RecordedReply {
  readonly chatId: string;
  readonly text: string;
}

export interface RecordingReplies extends ChatReplies {
  readonly sent: readonly RecordedReply[];
  failNext(): void;
}

export function createRecordingReplies(): RecordingReplies {
  const sent: RecordedReply[] = [];
  let failing = false;
  return {
    get sent() {
      return [...sent];
    },
    failNext() {
      failing = true;
    },
    async send(chatId, text) {
      if (failing) {
        failing = false;
        throw new Error("reply refused");
      }
      sent.push({ chatId, text });
    },
  };
}

/** Reads the same link store the link use case writes, so a link shows at once. */
export function createMemoryChatAccounts(
  links: TelegramLinkRepository,
  names: Readonly<Record<string, string>>,
): ChatAccounts {
  function account(userId: string): ChatAccount | null {
    const name = names[userId];
    if (name === undefined) return null;
    return { userId, displayName: name };
  }
  return {
    async forChat(chatId) {
      const link = await links.findByChat(chatId);
      return link === null ? null : account(link.userId);
    },
    async forUser(userId) {
      return account(userId);
    },
  };
}

export interface FakeOperationCommands extends OperationCommands {
  readonly runs: readonly CommandRequest[];
  reply(command: string, run: CommandRun): void;
  list(commands: readonly CommandHelp[]): void;
}

/** Answers the commands it is given and records who ran them. */
export function createFakeOperationCommands(): FakeOperationCommands {
  let listed: readonly CommandHelp[] = [];
  const replies = new Map<string, CommandRun>();
  const runs: CommandRequest[] = [];
  return {
    get runs() {
      return [...runs];
    },
    reply(command, run) {
      replies.set(command, run);
    },
    list(commands) {
      listed = commands;
    },
    has: (command) => replies.has(command),
    listed: () => listed,
    async run(request) {
      runs.push(request);
      const run = replies.get(request.command);
      if (run === undefined) throw new Error("no reply set");
      return run;
    },
  };
}
