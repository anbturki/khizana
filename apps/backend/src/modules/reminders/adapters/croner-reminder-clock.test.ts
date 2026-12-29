import { describe, expect, test } from "bun:test";
import { createCronerReminderClock } from "./croner-reminder-clock";

const clock = createCronerReminderClock();

describe("croner reminder clock", () => {
  test("fires at the member's wall-clock time, not UTC", () => {
    const after = new Date("2026-11-08T00:00:00Z");
    expect(clock.nextFire("09:30", "Asia/Riyadh", after)?.toISOString()).toBe(
      "2026-11-08T06:30:00.000Z",
    );
  });

  test("is strictly after the given moment", () => {
    const at = new Date("2026-11-08T06:30:00Z");
    expect(clock.nextFire("09:30", "Asia/Riyadh", at)?.toISOString()).toBe(
      "2026-11-09T06:30:00.000Z",
    );
  });

  test("follows daylight saving: the same wall time moves in UTC", () => {
    const winter = clock.nextFire("08:00", "America/New_York", new Date("2026-01-15T00:00:00Z"));
    const summer = clock.nextFire("08:00", "America/New_York", new Date("2026-07-15T00:00:00Z"));
    expect(winter?.toISOString()).toBe("2026-01-15T13:00:00.000Z");
    expect(summer?.toISOString()).toBe("2026-07-15T12:00:00.000Z");
  });

  test("refuses a malformed time or an unknown zone", () => {
    const after = new Date("2026-11-08T00:00:00Z");
    expect(clock.nextFire("9:30", "UTC", after)).toBeNull();
    expect(clock.nextFire("24:00", "UTC", after)).toBeNull();
    expect(clock.nextFire("09:30", "Mars/Base", after)).toBeNull();
    expect(clock.validTimeZone("Mars/Base")).toBe(false);
    expect(clock.validTimeZone("Asia/Riyadh")).toBe(true);
  });

  test("the local date follows the zone across midnight UTC", () => {
    const at = new Date("2026-11-08T22:30:00Z");
    expect(clock.localDate(at, "UTC")).toBe("2026-11-08");
    expect(clock.localDate(at, "Asia/Riyadh")).toBe("2026-11-09");
  });
});
