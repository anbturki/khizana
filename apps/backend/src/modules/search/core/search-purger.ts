import type { AppDataPurger } from "../../shared/app-data-purger";
import type { SearchIndex } from "./search-index-port";

export function createSearchPurger(index: SearchIndex): AppDataPurger {
  return {
    kind: "search_documents",
    purgeBatch: (scope) => index.removeAllFor(scope),
  };
}
