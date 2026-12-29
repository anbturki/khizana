import { REMINDER_KEY_PATTERN, REMINDER_LIMITS, TIME_OF_DAY_PATTERN } from "@khizana/shared/host";
import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";
import { declaresAny, PORT_PERMISSIONS } from "./port-permissions";

export function checkReminders(app: MiniApp, issues: IssueList): void {
  const { id, reminders = [] } = app.manifest;
  const at = `${id}.reminders`;
  if (reminders.length > REMINDER_LIMITS.perAppMax) {
    issues.add(at, `An app declares at most ${REMINDER_LIMITS.perAppMax} reminders.`);
  }
  if (reminders.length && !declaresAny(app, [PORT_PERMISSIONS.remindersWrite])) {
    issues.add(at, "Declaring reminders needs permission reminders.write.");
  }
  for (const reminder of reminders) {
    if (!REMINDER_KEY_PATTERN.test(reminder.key)) {
      issues.add(at, "A reminder key is lowercase words joined by underscores.");
    }
    const label = reminder.label.trim();
    if (label === "" || label.length > REMINDER_LIMITS.labelMaxChars) {
      issues.add(at, `A reminder label is 1 to ${REMINDER_LIMITS.labelMaxChars} characters.`);
    }
    if (!TIME_OF_DAY_PATTERN.test(reminder.defaultTimeOfDay)) {
      issues.add(at, "A reminder default time is 24-hour HH:MM.");
    }
  }
  for (const duplicate of findDuplicates(reminders.map((reminder) => reminder.key))) {
    issues.add(at, `Reminder key ${duplicate} is declared more than once.`);
  }
}
