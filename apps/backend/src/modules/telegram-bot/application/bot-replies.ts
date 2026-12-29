import type { ErrorCode } from "@anbase/errors";
import { TELEGRAM_LINK_ERROR_CODES } from "@khizana/shared/host";
import type { ChatAccount } from "./bot-ports";

const SETTINGS = "Khizana Settings, Integrations";
const NEW_CODE = `Ask for a new one in ${SETTINGS}.`;
const LINE = "\n";
const PARAGRAPH = "\n\n";
const UNNAMED_ACCOUNT = "your Khizana account";

export interface CommandHelp {
  readonly usage: string;
  readonly description: string;
}

export const BOT_REPLIES = {
  linkUsage: `Send /link and the code shown in ${SETTINGS}.`,
  failed: "Something went wrong on our side. Try again in a few minutes.",
} as const;

const NOT_FOUND = "not_found" satisfies ErrorCode;
const RATE_LIMITED = "rate_limited" satisfies ErrorCode;
const UNPROCESSABLE = "unprocessable" satisfies ErrorCode;

/** Keyed by the error code the link use case throws; any other error is not a refusal. */
export const LINK_REFUSAL_REPLIES: ReadonlyMap<string, string> = new Map([
  [NOT_FOUND, `That code is not valid. ${NEW_CODE}`],
  [TELEGRAM_LINK_ERROR_CODES.codeExpired, `That code has expired. ${NEW_CODE}`],
  [TELEGRAM_LINK_ERROR_CODES.codeUsed, `That code was already used. ${NEW_CODE}`],
  [
    TELEGRAM_LINK_ERROR_CODES.chatInUse,
    `This Telegram account is linked to another Khizana account. Unlink it there first, in ${SETTINGS}.`,
  ],
  [RATE_LIMITED, "Too many tries. Wait a few minutes, then try again."],
  [UNPROCESSABLE, "This chat cannot be linked. Send the code from a private chat with the bot."],
]);

function accountName(account: ChatAccount | null): string {
  return account?.displayName ?? UNNAMED_ACCOUNT;
}

/** Names the account, so a code sent from the wrong chat is noticed at once. */
export function linkedReply(account: ChatAccount | null): string {
  return [
    `Linked. This chat is now connected to the Khizana account: ${accountName(account)}.`,
    `You can unlink it at any time in ${SETTINGS}. If you did not ask for this, unlink it there now.`,
  ].join(PARAGRAPH);
}

function commandList(commands: readonly CommandHelp[]): string {
  const lines = commands.map((command) => `${command.usage} - ${command.description}`);
  return ["Commands:", ...lines].join(LINE);
}

export function helpReply(account: ChatAccount | null, commands: readonly CommandHelp[]): string {
  if (account === null) {
    return [
      `This chat is not linked to Khizana yet. Get a code in ${SETTINGS}.`,
      commandList(commands),
    ].join(PARAGRAPH);
  }
  return [
    `This chat is linked to the Khizana account: ${accountName(account)}.`,
    commandList(commands),
    `To unlink, open ${SETTINGS}.`,
  ].join(PARAGRAPH);
}
