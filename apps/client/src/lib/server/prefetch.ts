import { type DehydratedState, dehydrate, QueryClient } from "@tanstack/react-query";
import { getAsUser } from "./api-origin";

export interface PrefetchEntry {
  readonly key: readonly unknown[];
  readonly path: string;
  readonly query?: Record<string, string>;
  /** The page is read by an infinite query, whose cache holds a list of pages. */
  readonly infinite?: boolean;
}

/**
 * Asks the api for what a page is about to ask for, so the first paint already has it.
 * An entry the api cannot answer is left out; the page then loads it itself and shows its own error.
 */
export async function prefetchState(entries: readonly PrefetchEntry[]): Promise<DehydratedState> {
  const client = new QueryClient();
  await Promise.all(
    entries.map(async (entry) => {
      const body = await getAsUser(entry.path, entry.query);
      if (body === null) return;
      const data = entry.infinite ? { pages: [body], pageParams: [undefined] } : body;
      client.setQueryData(entry.key, data);
    }),
  );
  return dehydrate(client);
}
