import type { NotifyChannel } from "@khizana/shared/host";

export const TELEGRAM_CHANNEL = "telegram" satisfies NotifyChannel;

/** How often a page waiting on the bot asks whether the link exists yet. */
export const TELEGRAM_LINK_POLL_MS = 3000;

const SECOND_MS = 1000;
const SECONDS_PER_MINUTE = 60;
const CLOCK_DIGITS = 2;

/** Whole seconds from `now` until `until`, never below zero. */
export function secondsUntil(until: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(until) - now) / SECOND_MS));
}

/** `m:ss`, the way a countdown reads. */
export function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(CLOCK_DIGITS, "0");
  return `${minutes}:${rest}`;
}

/** The bot's handle from its deep link, e.g. `khizana_bot` from `https://t.me/khizana_bot?start=x`. */
export function botNameFromDeepLink(deepLink: string | null): string | null {
  if (deepLink === null) return null;
  const [name = ""] = new URL(deepLink).pathname.split("/").filter(Boolean);
  if (name === "") return null;
  return name;
}
