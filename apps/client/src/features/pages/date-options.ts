import { isIsoDay } from "@khizana/shared/host";

export const RELATIVE_DAYS = ["today", "tomorrow", "yesterday"] as const;
export type RelativeDay = (typeof RELATIVE_DAYS)[number];
const DAY_OFFSET = { today: 0, tomorrow: 1, yesterday: -1 } as const satisfies Record<
  RelativeDay,
  number
>;

const ID_PREFIX = "date:";
const ISO_DAY_CHARS = 10;

export interface DateOption {
  /** The picker id: a prefix no page id carries, then the day. */
  readonly id: string;
  readonly day: string;
  /** The word that matched, or null for a typed YYYY-MM-DD. */
  readonly relative: RelativeDay | null;
}

// The member's own calendar day, not the UTC one.
function localIsoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function shifted(now: Date, days: number): Date {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  return date;
}

function option(day: string, relative: RelativeDay | null): DateOption {
  return { id: `${ID_PREFIX}${day}`, day, relative };
}

/** Dates an `@` query names: a typed YYYY-MM-DD, or today, tomorrow or yesterday by prefix. */
export function dateOptions(query: string, now: Date): DateOption[] {
  if (isIsoDay(query)) return [option(query, null)];
  if (query === "") return [];
  return RELATIVE_DAYS.filter((name) => name.startsWith(query)).map((name) =>
    option(localIsoDay(shifted(now, DAY_OFFSET[name])), name),
  );
}

export function dateOfOption(id: string): string | null {
  if (!id.startsWith(ID_PREFIX)) return null;
  const day = id.slice(ID_PREFIX.length, ID_PREFIX.length + ISO_DAY_CHARS);
  return isIsoDay(day) ? day : null;
}
