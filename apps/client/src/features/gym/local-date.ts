import { WEEKDAYS, type Weekday } from "@khizana/mini-app-gym";

const pad = (value: number) => value.toString().padStart(2, "0");

/** The member's calendar date where the browser is, as `YYYY-MM-DD`: what the day's operations take. */
export function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function localWeekday(now: Date): Weekday {
  return WEEKDAYS[now.getDay()] ?? WEEKDAYS[0];
}

/** A `YYYY-MM-DD` date as a Date at local noon, so formatting it never slips to the next day. */
export function dateAtNoon(date: string): Date {
  return new Date(`${date}T12:00:00`);
}
