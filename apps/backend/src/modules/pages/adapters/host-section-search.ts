import { PAGE_RESOURCE_KIND, PLATFORM_APP } from "@khizana/shared/host";
import type { SearchUseCases } from "../../search/core/use-cases";
import type { PageSectionSearch } from "../application/page-section-search";

/** Page sections through the host search use case, which drops a hit its resolver refuses. */
export function createHostSectionSearch(
  search: Pick<SearchUseCases, "searchSections">,
): PageSectionSearch {
  return {
    async query(ctx, query) {
      const hits = await search.searchSections(ctx, PLATFORM_APP, {
        kind: PAGE_RESOURCE_KIND,
        text: query.text,
        resourceIds: query.pageIds,
        updatedAfter: query.updatedAfter,
        limit: query.limit,
      });
      return hits.map((hit) => ({
        pageId: hit.ref.id,
        sectionId: hit.sectionId,
        snippet: hit.snippet,
      }));
    },
  };
}
