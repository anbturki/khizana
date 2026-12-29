import type { MessageEntity } from "./inbound-update";

const BOT_COMMAND_ENTITY = "bot_command";
const COMMAND_PREFIX = "/";
const BOT_MENTION = "@";
const WHITESPACE = /\s+/;

export interface ParsedCommand {
  /** Lowercased, without the slash or an `@bot` suffix. */
  readonly name: string;
  readonly args: readonly string[];
}

function opensMessage(entity: MessageEntity): boolean {
  return entity.type === BOT_COMMAND_ENTITY && entity.offset === 0;
}

/** A command entity must open the message; the name and arguments come from the text itself, so the entity length is not relied on. */
export function parseCommand(
  text: string,
  entities: readonly MessageEntity[],
): ParsedCommand | null {
  if (!entities.some(opensMessage)) return null;
  const [token = "", ...args] = text.trim().split(WHITESPACE);
  if (!token.startsWith(COMMAND_PREFIX)) return null;
  const [name = ""] = token.slice(COMMAND_PREFIX.length).split(BOT_MENTION);
  return { name: name.toLowerCase(), args };
}
