const MONTH_CHARS = 7;
const DATE_CHARS = 10;

/** The UTC `YYYY-MM-DD` of an instant. */
export function utcDate(at: Date): string {
  return at.toISOString().slice(0, DATE_CHARS);
}

/** The `YYYY-MM` of a `YYYY-MM-DD` date. */
export function monthOf(date: string): string {
  return date.slice(0, MONTH_CHARS);
}
