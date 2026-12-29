export const RECENT_SEARCHES_KEY = "khizana.recent-searches";
export const RECENT_SEARCHES_MAX = 5;

/** Only the two calls this needs, so tests and the browser pass their own store. */
export interface RecentStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function readRecentSearches(store: RecentStore): string[] {
  const raw = store.getItem(RECENT_SEARCHES_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return isTextList(parsed) ? parsed.slice(0, RECENT_SEARCHES_MAX) : [];
  } catch {
    return [];
  }
}

/** Puts `text` first, drops an older copy of it, and keeps the newest few. */
export function rememberSearch(store: RecentStore, text: string): void {
  const trimmed = text.trim();
  if (trimmed === "") return;
  const rest = readRecentSearches(store).filter((item) => item !== trimmed);
  const next = [trimmed, ...rest].slice(0, RECENT_SEARCHES_MAX);
  store.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
}
