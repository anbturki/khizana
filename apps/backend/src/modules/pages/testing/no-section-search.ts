import type { PageSectionSearch } from "../application/page-section-search";

/** For harnesses with no search index: every query finds nothing. */
export const noSectionSearch: PageSectionSearch = {
  async query() {
    return [];
  },
};
