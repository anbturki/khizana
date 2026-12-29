import { describe, expect, test } from "bun:test";
import type { MessageEntity } from "./inbound-update";
import { parseCommand } from "./parse-command";

function command(length: number, offset = 0): MessageEntity {
  return { type: "bot_command", offset, length };
}

describe("parseCommand", () => {
  test("reads the name and the words after it", () => {
    expect(parseCommand("/link  abc_DEF-123 ", [command(5)])).toEqual({
      name: "link",
      args: ["abc_DEF-123"],
    });
  });

  test("drops an @bot suffix and lowercases the name", () => {
    expect(parseCommand("/Help@khizana_bot", [command(16)])).toEqual({ name: "help", args: [] });
  });

  test("the arguments keep any character, surrogate pairs included", () => {
    const text = "/start 🙂code";
    expect(parseCommand(text, [command(6)])).toEqual({ name: "start", args: ["🙂code"] });
  });

  test("text with no command entity, or one that does not open the message, is not a command", () => {
    expect(parseCommand("/link abc", [])).toBeNull();
    expect(parseCommand("hi /help", [command(5, 3)])).toBeNull();
    expect(parseCommand("@someone", [{ type: "mention", offset: 0, length: 8 }])).toBeNull();
  });

  test("an entity that stops before the @bot suffix still gives the same command", () => {
    expect(parseCommand("/link@khizana_bot abc", [command(5)])).toEqual({
      name: "link",
      args: ["abc"],
    });
  });

  test("an entity that does not start with a slash is refused", () => {
    expect(parseCommand("link abc", [command(4)])).toBeNull();
  });
});
