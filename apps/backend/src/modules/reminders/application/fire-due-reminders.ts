import type { ReminderClock } from "./reminder-clock";
import type { ReminderRepository, ReminderSetting } from "./reminder-store";

const DEFAULT_TIME_ZONE = "UTC";
export const FIRE_BATCH_LIMIT = 200;

export interface ReminderNotifier {
  notify(setting: ReminderSetting): Promise<void>;
}

export interface FireDueDeps {
  readonly reminders: ReminderRepository;
  readonly clock: ReminderClock;
  readonly notifier: ReminderNotifier;
}

export interface FireDueResult {
  readonly fired: number;
  readonly skipped: number;
  readonly failed: number;
}

/**
 * Takes each due reminder with a compare-and-set on its next fire before sending, so two sweeps
 * never send twice. A send that fails is not retried: the next fire is already scheduled.
 */
export async function fireDueReminders(deps: FireDueDeps, now: Date): Promise<FireDueResult> {
  const { reminders, clock, notifier } = deps;
  let fired = 0;
  let skipped = 0;
  let failed = 0;
  for (const setting of await reminders.due(now, FIRE_BATCH_LIMIT)) {
    const scheduled = setting.nextFireAt;
    if (scheduled === null) continue;
    const zone = (await reminders.timeZoneOf(setting.userId)) ?? DEFAULT_TIME_ZONE;
    const next = clock.nextFire(setting.timeOfDay, zone, now);
    if (!(await reminders.advance(setting, scheduled, next))) continue;
    if (await reminders.isSatisfied(setting, clock.localDate(scheduled, zone))) {
      skipped += 1;
      continue;
    }
    try {
      await notifier.notify(setting);
      fired += 1;
    } catch {
      failed += 1;
    }
  }
  return { fired, skipped, failed };
}
