import type { CatalogEntry, Installation } from "@/features/apps/api";
import { list } from "./catalog-fixtures";
import { json, stubFetch } from "./fetch-stub";

/** Answers the catalog and installation reads; every write echoes back an installation. */
export function stubApps(catalog: readonly CatalogEntry[], installations: readonly Installation[]) {
  return stubFetch((call) => {
    const path = new URL(call.url).pathname;
    if (path === "/api/apps") return json(list([...catalog]));
    if (call.method !== "GET") return json(installations[0] ?? {});
    if (path.endsWith("/installations")) return json(list([...installations]));
    return json(list([]));
  });
}
