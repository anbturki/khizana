import { describe, expect, test } from "bun:test";
import { dateAtNoon, localDate, localWeekday } from "./local-date";

describe("local date", () => {
  test("uses the browser's calendar day, not the UTC one", () => {
    const lateEvening = new Date(2026, 10, 9, 23, 30);
    expect(localDate(lateEvening)).toBe("2026-11-09");
    const justAfterMidnight = new Date(2026, 0, 1, 0, 5);
    expect(localDate(justAfterMidnight)).toBe("2026-01-01");
  });

  test("pads month and day", () => {
    expect(localDate(new Date(2026, 2, 4, 12))).toBe("2026-03-04");
  });

  test("names the local weekday", () => {
    expect(localWeekday(new Date(2026, 10, 9, 12))).toBe("monday");
    expect(localWeekday(new Date(2026, 10, 8, 23, 59))).toBe("sunday");
  });

  test("a stored date turns back into the same calendar day", () => {
    expect(localDate(dateAtNoon("2026-11-09"))).toBe("2026-11-09");
  });
});
