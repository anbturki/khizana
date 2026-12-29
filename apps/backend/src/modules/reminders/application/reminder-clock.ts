export interface ReminderClock {
  validTimeZone(timeZone: string): boolean;
  /** The first moment strictly after `after` when the wall clock in `timeZone` reads `timeOfDay` (HH:MM); null for an invalid input. */
  nextFire(timeOfDay: string, timeZone: string, after: Date): Date | null;
  /** The calendar date (YYYY-MM-DD) in `timeZone` at the given moment. */
  localDate(at: Date, timeZone: string): string;
}
