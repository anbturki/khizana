import { describe, expect, test } from "bun:test";
import type { Recurrence } from "./recurrence";

// A Monday, so weekday patterns have a known answer.
const AFTER = new Date("2026-09-28T10:00:00.000Z");

export function describeRecurrenceContract(name: string, recurrence: Recurrence): void {
  describe(`recurrence contract (${name})`, () => {
    test.each([
      ["* * * * *", "2026-09-28T10:01:00.000Z"],
      ["*/15 * * * *", "2026-09-28T10:15:00.000Z"],
      ["0 9 * * 1", "2026-10-05T09:00:00.000Z"],
      ["0 0 1 * *", "2026-10-01T00:00:00.000Z"],
      ["30 23 * * *", "2026-09-28T23:30:00.000Z"],
    ])("%s after 10:00 UTC next runs at %s", (cron, expected) => {
      expect(recurrence.valid(cron)).toBe(true);
      expect(recurrence.next(cron, AFTER)?.toISOString()).toBe(expected);
    });

    test("the next time is strictly after the given time", () => {
      const onTheMinute = new Date("2026-09-28T10:15:00.000Z");
      expect(recurrence.next("*/15 * * * *", onTheMinute)?.toISOString()).toBe(
        "2026-09-28T10:30:00.000Z",
      );
    });

    test.each(["* * * * * *", "61 * * * *", "nope", ""])("%p is not a five-field cron", (cron) => {
      expect(recurrence.valid(cron)).toBe(false);
      expect(recurrence.next(cron, AFTER)).toBeNull();
    });

    test("a cron that never fires has no next time", () => {
      expect(recurrence.next("0 0 30 2 *", AFTER)).toBeNull();
    });
  });
}
