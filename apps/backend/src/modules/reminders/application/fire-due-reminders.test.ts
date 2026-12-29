import { describe, expect, test } from "bun:test";
import { createCronerReminderClock } from "../adapters/croner-reminder-clock";
import { createMemoryReminders } from "../testing/memory-reminders";
import { fireDueReminders } from "./fire-due-reminders";
import type { ReminderSetting } from "./reminder-store";

const clock = createCronerReminderClock();
const NOW = new Date("2026-11-08T06:30:00.000Z");
const KEY = { workspaceId: "ws-1", userId: "u-1", app: "practice", key: "daily" };

function dueSetting(overrides: Partial<ReminderSetting> = {}): ReminderSetting {
  return {
    ...KEY,
    enabled: true,
    timeOfDay: "09:00",
    nextFireAt: new Date("2026-11-08T06:00:00.000Z"),
    ...overrides,
  };
}

async function setup(setting = dueSetting()) {
  const reminders = createMemoryReminders();
  await reminders.setTimeZone("u-1", "Asia/Riyadh");
  await reminders.save(setting);
  const sent: ReminderSetting[] = [];
  const notifier = { notify: async (s: ReminderSetting) => void sent.push(s) };
  return { reminders, sent, deps: { reminders, clock, notifier } };
}

describe("fireDueReminders", () => {
  test("sends a due reminder once and schedules tomorrow in the member's zone", async () => {
    const { reminders, sent, deps } = await setup();
    expect(await fireDueReminders(deps, NOW)).toEqual({ fired: 1, skipped: 0, failed: 0 });
    expect(sent).toHaveLength(1);
    expect((await reminders.find(KEY))?.nextFireAt?.toISOString()).toBe("2026-11-09T06:00:00.000Z");
    expect(await fireDueReminders(deps, NOW)).toEqual({ fired: 0, skipped: 0, failed: 0 });
  });

  test("skips the send, but still schedules, when the day is already satisfied", async () => {
    const { reminders, sent, deps } = await setup();
    await reminders.markSatisfied(KEY, "2026-11-08");
    expect(await fireDueReminders(deps, NOW)).toEqual({ fired: 0, skipped: 1, failed: 0 });
    expect(sent).toHaveLength(0);
    expect((await reminders.find(KEY))?.nextFireAt?.toISOString()).toBe("2026-11-09T06:00:00.000Z");
  });

  test("a disabled or future reminder is left alone", async () => {
    const off = await setup(dueSetting({ enabled: false }));
    expect(await fireDueReminders(off.deps, NOW)).toEqual({ fired: 0, skipped: 0, failed: 0 });
    const later = await setup(dueSetting({ nextFireAt: new Date("2026-11-08T07:00:00.000Z") }));
    expect(await fireDueReminders(later.deps, NOW)).toEqual({ fired: 0, skipped: 0, failed: 0 });
  });

  test("a failing send is counted, not retried, and does not stop the others", async () => {
    const { reminders, deps } = await setup();
    await reminders.save(dueSetting({ userId: "u-2" }));
    let calls = 0;
    const notifier = {
      notify: async () => {
        calls += 1;
        if (calls === 1) throw new Error("channel down");
      },
    };
    expect(await fireDueReminders({ ...deps, notifier }, NOW)).toEqual({
      fired: 1,
      skipped: 0,
      failed: 1,
    });
    expect(await fireDueReminders({ ...deps, notifier }, NOW)).toEqual({
      fired: 0,
      skipped: 0,
      failed: 0,
    });
  });

  test("two sweeps at once send once", async () => {
    const { sent, deps } = await setup();
    await Promise.all([fireDueReminders(deps, NOW), fireDueReminders(deps, NOW)]);
    expect(sent).toHaveLength(1);
  });
});
