import { describe, expect, test } from "bun:test";
import { ConfigError } from "@anbase/env";
import { loadTelegramLinkEnv } from "./telegram-link-env";

describe("loadTelegramLinkEnv", () => {
  test("unset or blank means no bot", () => {
    expect(loadTelegramLinkEnv({})).toEqual({ botUsername: null });
    expect(loadTelegramLinkEnv({ TELEGRAM_BOT_USERNAME: "" })).toEqual({ botUsername: null });
  });

  test("reads a bot username", () => {
    expect(loadTelegramLinkEnv({ TELEGRAM_BOT_USERNAME: "khizana_bot" })).toEqual({
      botUsername: "khizana_bot",
    });
  });

  test.each([
    "khizana",
    "bot",
    "khizana-bot",
    "khizana_bot?start=x",
    `${"a".repeat(30)}bot`,
  ])("refuses %p", (value) => {
    expect(() => loadTelegramLinkEnv({ TELEGRAM_BOT_USERNAME: value })).toThrow(ConfigError);
  });
});
