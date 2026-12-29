import { TIME_OF_DAY_PATTERN } from "@khizana/shared/host";
import { Cron } from "croner";
import type { ReminderClock } from "../application/reminder-clock";

const LOCAL_DATE_LOCALE = "en-CA";

function dailyCron(timeOfDay: string, timeZone: string): Cron | null {
  if (!validTimeZone(timeZone)) return null;
  const match = TIME_OF_DAY_PATTERN.exec(timeOfDay);
  if (match === null) return null;
  const [, hour = "", minute = ""] = match;
  try {
    return new Cron(`${Number(minute)} ${Number(hour)} * * *`, {
      timezone: timeZone,
      mode: "5-part",
    });
  } catch {
    return null;
  }
}

function validTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat(LOCAL_DATE_LOCALE, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function createCronerReminderClock(): ReminderClock {
  return {
    validTimeZone,
    nextFire: (timeOfDay, timeZone, after) =>
      dailyCron(timeOfDay, timeZone)?.nextRun(after) ?? null,
    localDate: (at, timeZone) =>
      new Intl.DateTimeFormat(LOCAL_DATE_LOCALE, { timeZone }).format(at),
  };
}
