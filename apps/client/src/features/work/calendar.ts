import type { TaskRow } from "./rows";

const DAYS_PER_WEEK = 7;

export interface CalendarDay {
  readonly date: string;
  readonly inMonth: boolean;
  readonly tasks: readonly TaskRow[];
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function isoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** The member's current month as `YYYY-MM`, read from the browser's clock. */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/** Today in the member's own time zone as `YYYY-MM-DD`. */
export function localToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function monthStart(month: string): Date {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (index ?? 1) - 1, 1));
}

export function shiftMonth(month: string, step: number): string {
  const start = monthStart(month);
  start.setUTCMonth(start.getUTCMonth() + step);
  return isoDate(start).slice(0, 7);
}

/** The first and last day of the month, for a due-date filter. */
export function monthRange(month: string): { readonly from: string; readonly to: string } {
  const start = monthStart(month);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return { from: isoDate(start), to: isoDate(end) };
}

/** Whole weeks, Monday first, covering the month, each day with the tasks due on it. */
export function monthGrid(month: string, rows: readonly TaskRow[]): CalendarDay[][] {
  const start = monthStart(month);
  const lead = (start.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  const cursor = new Date(start);
  cursor.setUTCDate(cursor.getUTCDate() - lead);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  const weeks: CalendarDay[][] = [];
  while (cursor <= end || weeks.length === 0) {
    const week: CalendarDay[] = [];
    for (let day = 0; day < DAYS_PER_WEEK; day += 1) {
      const date = isoDate(cursor);
      week.push({
        date,
        inMonth: cursor.getUTCMonth() === start.getUTCMonth(),
        tasks: rows.filter((row) => row.due === date),
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** The month's days that have tasks, in date order, for the phone agenda. */
export function agendaDays(month: string, rows: readonly TaskRow[]): CalendarDay[] {
  const { from, to } = monthRange(month);
  const dates = [...new Set(rows.map((row) => row.due))]
    .filter((due): due is string => due !== null && due >= from && due <= to)
    .sort();
  return dates.map((date) => ({
    date,
    inMonth: true,
    tasks: rows.filter((row) => row.due === date),
  }));
}

/** A UTC date for formatting a `YYYY-MM-DD` without the browser shifting its day. */
export function dateOf(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}
