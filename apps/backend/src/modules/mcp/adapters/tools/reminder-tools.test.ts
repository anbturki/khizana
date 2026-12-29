import { describe, expect, test } from "bun:test";
import { createReminderHarness } from "../../../reminders/testing/reminder-harness";
import { createReminderTools, REMINDER_TOOL_NAMES } from "./reminder-tools";

describe("reminder tools", () => {
  const h = createReminderHarness();
  const tools = createReminderTools({ reminders: h.useCases });

  test("exposes the four named tools, writes open to every member", () => {
    expect(tools.map((tool) => tool.descriptor.name).sort()).toEqual(
      Object.values(REMINDER_TOOL_NAMES).sort(),
    );
    const writes = tools.filter((tool) => tool.access === "write");
    expect(writes).toHaveLength(3);
    expect(writes.every((tool) => tool.minRole === "viewer")).toBe(true);
  });
});
