import { describe, expect, test } from "bun:test";
import { dayPeriod, greetingName } from "./greeting";

describe("greeting", () => {
  test("the hour picks the part of the day", () => {
    expect(dayPeriod(5)).toBe("morning");
    expect(dayPeriod(11)).toBe("morning");
    expect(dayPeriod(12)).toBe("afternoon");
    expect(dayPeriod(17)).toBe("afternoon");
    expect(dayPeriod(18)).toBe("evening");
    expect(dayPeriod(2)).toBe("evening");
  });

  test("people are greeted by their first name, else the start of their email", () => {
    expect(greetingName("Sam Rivers", "sam@example.test")).toBe("Sam");
    expect(greetingName("  ", "sam@example.test")).toBe("sam");
    expect(greetingName("sam@example.test", "sam@example.test")).toBe("sam");
  });
});
