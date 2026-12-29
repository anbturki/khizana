import { describe, expect, test } from "bun:test";
import { botNameFromDeepLink, formatClock, secondsUntil } from "./link-code";

describe("telegram link code", () => {
  test("seconds left round up and stop at zero", () => {
    const now = Date.parse("2026-11-08T10:00:00Z");
    expect(secondsUntil("2026-11-08T10:10:00Z", now)).toBe(600);
    expect(secondsUntil("2026-11-08T10:00:00.200Z", now)).toBe(1);
    expect(secondsUntil("2026-11-08T09:59:00Z", now)).toBe(0);
  });

  test("a countdown reads as minutes and padded seconds", () => {
    expect(formatClock(600)).toBe("10:00");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(0)).toBe("0:00");
  });

  test("the bot's handle comes from its deep link", () => {
    expect(botNameFromDeepLink("https://t.me/khizana_bot?start=abc")).toBe("khizana_bot");
    expect(botNameFromDeepLink("https://t.me/?start=abc")).toBeNull();
    expect(botNameFromDeepLink(null)).toBeNull();
  });
});
