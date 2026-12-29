import { describe, expect, test } from "bun:test";
import {
  RECENT_SEARCHES_KEY,
  RECENT_SEARCHES_MAX,
  type RecentStore,
  readRecentSearches,
  rememberSearch,
} from "./recent-searches";

function memoryStore(initial: Record<string, string> = {}): RecentStore {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

describe("recent searches", () => {
  test("the newest search comes first and a repeat moves to the front", () => {
    const store = memoryStore();
    rememberSearch(store, "notes");
    rememberSearch(store, "invoice");
    rememberSearch(store, " notes ");
    expect(readRecentSearches(store)).toEqual(["notes", "invoice"]);
  });

  test("only the newest few are kept and blank text is never stored", () => {
    const store = memoryStore();
    for (let index = 0; index < RECENT_SEARCHES_MAX + 2; index++)
      rememberSearch(store, `q${index}`);
    rememberSearch(store, "  ");
    expect(readRecentSearches(store)).toHaveLength(RECENT_SEARCHES_MAX);
    expect(readRecentSearches(store)[0]).toBe(`q${RECENT_SEARCHES_MAX + 1}`);
  });

  test("a stored value that is not a list of text reads as nothing", () => {
    expect(readRecentSearches(memoryStore({ [RECENT_SEARCHES_KEY]: "{oops" }))).toEqual([]);
    expect(readRecentSearches(memoryStore({ [RECENT_SEARCHES_KEY]: "[1,2]" }))).toEqual([]);
  });
});
