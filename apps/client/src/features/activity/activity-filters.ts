import {
  AUDIT_RESULTS,
  AUDIT_SOURCES,
  type AuditResult,
  type AuditSource,
} from "@khizana/shared/host";
import type { ActivityItem } from "./api";

export const ANY = "all";
type Any = typeof ANY;

export const WHO = { all: ANY, me: "me", agents: "agents" } as const;
export const WHO_FILTERS = [WHO.all, WHO.me, WHO.agents] as const;
export type WhoFilter = (typeof WHO_FILTERS)[number];

export const CHANNEL_FILTERS = [ANY, ...AUDIT_SOURCES] as const;
export const RESULT_FILTERS = [ANY, ...AUDIT_RESULTS] as const;

export const WHEN = { day: "day", week: "week", month: "month", all: ANY } as const;
export const WHEN_FILTERS = [WHEN.day, WHEN.week, WHEN.month, WHEN.all] as const;
export type WhenFilter = (typeof WHEN_FILTERS)[number];

export const DAY_MS = 24 * 60 * 60 * 1000;
const WHEN_DAYS = { day: 1, week: 7, month: 30 } as const satisfies Record<
  Exclude<WhenFilter, Any>,
  number
>;

export const USER_ACTOR = "user" satisfies ActivityItem["actor"]["kind"];
export const MCP_SOURCE = "mcp" satisfies AuditSource;
export const FAILURE = "failure" satisfies AuditResult;

export interface ActivityFilter {
  readonly text: string;
  readonly who: WhoFilter;
  readonly channel: AuditSource | Any;
  readonly app: string;
  readonly result: AuditResult | Any;
  readonly when: WhenFilter;
}

export const DEFAULT_ACTIVITY_FILTER: ActivityFilter = {
  text: "",
  who: ANY,
  channel: ANY,
  app: ANY,
  result: ANY,
  when: WHEN.week,
};

export interface FilterContext {
  readonly userId: string;
  readonly now: Date;
  /** The words a row reads as, so the search matches what the member sees. */
  readonly textOf: (item: ActivityItem) => string;
}

export function isAgentItem(item: ActivityItem): boolean {
  return item.agent !== null || item.source === MCP_SOURCE;
}

function isMine(item: ActivityItem, userId: string): boolean {
  return item.actor.kind === USER_ACTOR && item.actor.id === userId;
}

function passesWho(item: ActivityItem, who: WhoFilter, userId: string): boolean {
  if (who === WHO.me) return isMine(item, userId);
  if (who === WHO.agents) return isAgentItem(item);
  return true;
}

function passesWhen(item: ActivityItem, when: WhenFilter, now: Date): boolean {
  if (when === ANY) return true;
  return now.getTime() - Date.parse(item.at) <= WHEN_DAYS[when] * DAY_MS;
}

function passesOne<T extends string>(value: T, chosen: T | Any): boolean {
  return chosen === ANY || value === chosen;
}

/** The loaded items the filters let through, in the order they came. */
export function filterActivity(
  items: readonly ActivityItem[],
  filter: ActivityFilter,
  context: FilterContext,
): ActivityItem[] {
  const needle = filter.text.trim().toLowerCase();
  return items.filter((item) => {
    if (!passesWho(item, filter.who, context.userId)) return false;
    if (!passesWhen(item, filter.when, context.now)) return false;
    if (!passesOne(item.source, filter.channel)) return false;
    if (!passesOne(item.result, filter.result)) return false;
    if (!passesOne(item.app, filter.app)) return false;
    return needle === "" || context.textOf(item).toLowerCase().includes(needle);
  });
}

export interface DayGroup {
  readonly key: string;
  readonly items: readonly ActivityItem[];
}

/** Consecutive items under the day `dayOf` names; the feed is newest first, so days stay in order. */
export function groupByDay(
  items: readonly ActivityItem[],
  dayOf: (item: ActivityItem) => string,
): DayGroup[] {
  const groups: { key: string; items: ActivityItem[] }[] = [];
  for (const item of items) {
    const key = dayOf(item);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

/** The apps the loaded items came from, for the App filter's choices. */
export function appsIn(items: readonly ActivityItem[]): string[] {
  return [...new Set(items.map((item) => item.app))].sort();
}
