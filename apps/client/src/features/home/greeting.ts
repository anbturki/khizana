export const DAY_PERIODS = ["morning", "afternoon", "evening"] as const;
export type DayPeriod = (typeof DAY_PERIODS)[number];

const AFTERNOON_FROM_HOUR = 12;
const EVENING_FROM_HOUR = 18;
const MORNING_FROM_HOUR = 5;

export function dayPeriod(hour: number): DayPeriod {
  if (hour >= MORNING_FROM_HOUR && hour < AFTERNOON_FROM_HOUR) return "morning";
  if (hour >= AFTERNOON_FROM_HOUR && hour < EVENING_FROM_HOUR) return "afternoon";
  return "evening";
}

const EMAIL_AT = "@";

/** The name to greet someone by: the first word of their name, else the start of their email. */
export function greetingName(name: string, email: string): string {
  const [first = ""] = name.trim().split(/\s+/);
  const looksLikeName = first !== "" && !first.includes(EMAIL_AT);
  if (looksLikeName) return first;
  const [local = email] = email.split(EMAIL_AT);
  return local;
}
