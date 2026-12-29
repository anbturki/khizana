import { describe, expect, test } from "bun:test";
import { WEEKDAYS } from "@khizana/mini-app-gym";
import { percentDone, WEEK_ORDER, weekSlots } from "./week";

describe("week", () => {
  test("runs Monday first through Sunday last, every weekday once", () => {
    expect(WEEK_ORDER[0]).toBe("monday");
    expect(WEEK_ORDER.at(-1)).toBe("sunday");
    expect(new Set(WEEK_ORDER).size).toBe(WEEKDAYS.length);
  });

  test("places a Sunday-first plan into Monday-first slots and leaves gaps empty", () => {
    const days = [
      { weekday: "sunday", label: "Rest" },
      { weekday: "monday", label: "Push" },
      { weekday: "thursday", label: "Legs" },
    ] as const;
    const slots = weekSlots(days);
    expect(slots.map((slot) => slot.weekday)).toEqual([...WEEK_ORDER]);
    expect(slots[0]?.day?.label).toBe("Push");
    expect(slots[1]?.day).toBeNull();
    expect(slots[3]?.day?.label).toBe("Legs");
    expect(slots[6]?.day?.label).toBe("Rest");
  });

  test("progress is a whole percentage that never divides by zero or passes 100", () => {
    expect(percentDone({ done: 4, total: 9 })).toBe(44);
    expect(percentDone({ done: 0, total: 0 })).toBe(0);
    expect(percentDone({ done: 5, total: 3 })).toBe(100);
  });
});
