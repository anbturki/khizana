import { describe, expect, test } from "bun:test";
import { UNREAD_BADGE_MAX, unreadBadge } from "./unread-count";

describe("unread badge", () => {
  test("nothing unread shows no badge", () => {
    expect(unreadBadge(0, false)).toBeNull();
  });

  test("a small count shows as is", () => {
    expect(unreadBadge(3, false)).toBe("3");
  });

  test("a count past the cap, or a page with more behind it, is capped", () => {
    expect(unreadBadge(UNREAD_BADGE_MAX + 1, false)).toBe("99+");
    expect(unreadBadge(10, true)).toBe("99+");
  });
});
