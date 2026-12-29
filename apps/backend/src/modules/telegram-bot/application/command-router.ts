import { AppError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import { TELEGRAM_LINK_STATUSES, type TelegramLinkStatus } from "@khizana/shared/host";
import type { TelegramLinkUseCases } from "../../identity-links/application/telegram-link-use-cases";
import type { ChatAccount, ChatAccounts, ChatReplies, SeenUpdates } from "./bot-ports";
import {
  BOT_REPLIES,
  type CommandHelp,
  helpReply,
  LINK_REFUSAL_REPLIES,
  linkedReply,
} from "./bot-replies";
import {
  type InboundMessage,
  type InboundSender,
  type InboundUpdate,
  TELEGRAM_CHAT_TYPES,
  type TelegramChatType,
} from "./inbound-update";
import type { OperationCommands } from "./operation-commands";
import { type ParsedCommand, parseCommand } from "./parse-command";

export const HOST_COMMANDS = { start: "start", link: "link", help: "help" } as const;
export type HostCommand = (typeof HOST_COMMANDS)[keyof typeof HOST_COMMANDS];

export const UPDATE_OUTCOMES = {
  ignored: "ignored",
  duplicate: "duplicate",
  linked: "linked",
  linkRefused: "link_refused",
  linkUsage: "link_usage",
  help: "help",
  appCommand: "app_command",
  failed: "failed",
} as const;
export type UpdateOutcome = (typeof UPDATE_OUTCOMES)[keyof typeof UPDATE_OUTCOMES];

/** What a log line may say about the command: never the text a member typed. */
export const LOGGED_COMMANDS = { none: "none", unknown: "unknown", app: "app" } as const;
type LoggedCommand = HostCommand | (typeof LOGGED_COMMANDS)[keyof typeof LOGGED_COMMANDS];

const PRIVATE_CHAT = "private" satisfies TelegramChatType;
const OTHER_CHAT = "other";
const NO_CHAT = "none";
const { linked: LINKED, notLinked: NOT_LINKED } = TELEGRAM_LINK_STATUSES;

interface ListedCommand extends CommandHelp {
  readonly shownWhen: readonly TelegramLinkStatus[];
}

const LISTED_COMMANDS: readonly ListedCommand[] = [
  {
    usage: `/${HOST_COMMANDS.link} <code>`,
    description: "link this chat to your Khizana account",
    shownWhen: [NOT_LINKED],
  },
  {
    usage: `/${HOST_COMMANDS.help}`,
    description: "show this list",
    shownWhen: [LINKED, NOT_LINKED],
  },
];

interface Handled {
  readonly outcome: UpdateOutcome;
  readonly reply: string;
  /** The error code of a refused link, safe to log. */
  readonly reason?: string;
}

const LINK_USAGE: Handled = { outcome: UPDATE_OUTCOMES.linkUsage, reply: BOT_REPLIES.linkUsage };
const HANDLED = "telegram update handled";

interface PrivateMessage {
  readonly message: InboundMessage;
  readonly sender: InboundSender;
  readonly requestId: string;
}

type CommandHandler = (incoming: PrivateMessage, command: ParsedCommand) => Promise<Handled>;

export interface TelegramCommandRouterDeps {
  readonly telegramLinks: Pick<TelegramLinkUseCases, "linkTelegram">;
  readonly accounts: ChatAccounts;
  readonly replies: ChatReplies;
  readonly seen: SeenUpdates;
  readonly commands: OperationCommands;
  readonly logger: Logger;
}

function chatTypeOf(message: InboundMessage | null): string {
  if (message === null) return NO_CHAT;
  const known: readonly string[] = TELEGRAM_CHAT_TYPES;
  return known.includes(message.chatType) ? message.chatType : OTHER_CHAT;
}

/** Groups and channels are out of scope: only a person's own chat with the bot is answered. */
function privateMessage(message: InboundMessage | null, requestId: string): PrivateMessage | null {
  if (message === null || message.sender === null) return null;
  if (chatTypeOf(message) !== PRIVATE_CHAT) return null;
  return { message, sender: message.sender, requestId };
}

function errorKind(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

function refusalOf(error: unknown): Handled | null {
  if (!(error instanceof AppError)) return null;
  const reply = LINK_REFUSAL_REPLIES.get(error.code);
  if (reply === undefined) return null;
  return { outcome: UPDATE_OUTCOMES.linkRefused, reply, reason: error.code };
}

function commandsFor(
  account: ChatAccount | null,
  appCommands: readonly CommandHelp[],
): readonly CommandHelp[] {
  const status = account === null ? NOT_LINKED : LINKED;
  const host = LISTED_COMMANDS.filter((command) => command.shownWhen.includes(status));
  return account === null ? host : [...appCommands, ...host];
}

/**
 * Turns a private message into a host command. Once an update is recorded as seen, a failure is
 * logged and replied to, never thrown, so Telegram does not redeliver it.
 */
export function createTelegramCommandRouter(deps: TelegramCommandRouterDeps) {
  const { telegramLinks, accounts, replies, seen, commands, logger } = deps;

  async function help(incoming: PrivateMessage): Promise<Handled> {
    const account = await accounts.forChat(incoming.message.chatId);
    return {
      outcome: UPDATE_OUTCOMES.help,
      reply: helpReply(account, commandsFor(account, commands.listed())),
    };
  }

  async function link(incoming: PrivateMessage, code: string): Promise<Handled> {
    const { message, sender, requestId } = incoming;
    const chat = { chatId: message.chatId, ...sender };
    try {
      const { userId } = await telegramLinks.linkTelegram({ code, chat, requestId });
      const account = await accounts.forUser(userId);
      return { outcome: UPDATE_OUTCOMES.linked, reply: linkedReply(account) };
    } catch (error) {
      const refusal = refusalOf(error);
      if (refusal === null) throw error;
      return refusal;
    }
  }

  async function linkCommand(incoming: PrivateMessage, command: ParsedCommand): Promise<Handled> {
    const [code] = command.args;
    if (code === undefined) return LINK_USAGE;
    return link(incoming, code);
  }

  async function startCommand(incoming: PrivateMessage, command: ParsedCommand): Promise<Handled> {
    const [code] = command.args;
    if (code === undefined) return help(incoming);
    return link(incoming, code);
  }

  const handlers: ReadonlyMap<string, CommandHandler> = new Map<HostCommand, CommandHandler>([
    [HOST_COMMANDS.start, startCommand],
    [HOST_COMMANDS.link, linkCommand],
    [HOST_COMMANDS.help, help],
  ]);

  function loggedCommand(command: ParsedCommand | null): LoggedCommand {
    if (command === null) return LOGGED_COMMANDS.none;
    const known = Object.values(HOST_COMMANDS).find((name) => name === command.name);
    if (known !== undefined) return known;
    return commands.has(command.name) ? LOGGED_COMMANDS.app : LOGGED_COMMANDS.unknown;
  }

  async function sendReply(updateId: number, chatId: string, text: string): Promise<boolean> {
    try {
      await replies.send(chatId, text);
      return true;
    } catch (error) {
      logger.warn({ updateId, kind: errorKind(error) }, "telegram reply not sent");
      return false;
    }
  }

  async function appCommand(incoming: PrivateMessage, command: ParsedCommand): Promise<Handled> {
    const account = await accounts.forChat(incoming.message.chatId);
    if (account === null) return help(incoming);
    const run = await commands.run({
      userId: account.userId,
      chatId: incoming.message.chatId,
      command: command.name,
      argsText: command.args.join(" "),
      requestId: incoming.requestId,
    });
    return { outcome: UPDATE_OUTCOMES.appCommand, reply: run.text, reason: run.kind };
  }

  async function dispatch(incoming: PrivateMessage, command: ParsedCommand | null) {
    if (command === null) return help(incoming);
    const handler = handlers.get(command.name);
    if (handler !== undefined) return handler(incoming, command);
    if (commands.has(command.name)) return appCommand(incoming, command);
    return help(incoming);
  }

  async function handlePrivate(updateId: number, incoming: PrivateMessage) {
    const { text, entities, chatId } = incoming.message;
    const command = text === null ? null : parseCommand(text, entities);
    const logged = { updateId, requestId: incoming.requestId, chatType: PRIVATE_CHAT };
    const name = loggedCommand(command);
    try {
      const handled = await dispatch(incoming, command);
      const replied = await sendReply(updateId, chatId, handled.reply);
      const { outcome, reason } = handled;
      logger.info({ ...logged, command: name, outcome, reason, replied }, HANDLED);
    } catch (error) {
      logger.error({ ...logged, command: name, kind: errorKind(error) }, "telegram update failed");
      const replied = await sendReply(updateId, chatId, BOT_REPLIES.failed);
      const outcome = UPDATE_OUTCOMES.failed;
      logger.info({ ...logged, command: name, outcome, replied }, HANDLED);
    }
  }

  async function handleUpdate(update: InboundUpdate, requestId: string): Promise<void> {
    const { updateId, message } = update;
    const logged = {
      updateId,
      requestId,
      chatType: chatTypeOf(message),
      command: LOGGED_COMMANDS.none,
    };
    const incoming = privateMessage(message, requestId);
    if (incoming === null) {
      logger.info({ ...logged, outcome: UPDATE_OUTCOMES.ignored }, HANDLED);
      return;
    }
    if (!(await seen.firstSighting(updateId))) {
      logger.info({ ...logged, outcome: UPDATE_OUTCOMES.duplicate }, HANDLED);
      return;
    }
    await handlePrivate(updateId, incoming);
  }

  return { handleUpdate };
}

export type TelegramCommandRouter = ReturnType<typeof createTelegramCommandRouter>;
