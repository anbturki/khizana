import { z } from "zod";
import { contractRequest } from "@/lib/contract-fetch";
import { listEnvelope } from "@/lib/list-envelope";

// HOST_LIMITS.searchQueryChars: the longest query the api accepts.
export const SEARCH_QUERY_MAX_CHARS = 256;
export const SEARCH_PARAM = "q";

const hitSchema = z.object({
  ref: z.object({ app: z.string(), kind: z.string(), id: z.string() }),
  uri: z.string(),
  card: z.object({ title: z.string(), subtitle: z.string().optional() }),
  snippet: z.string(),
  updatedAt: z.string(),
});

const resultsSchema = listEnvelope(hitSchema);

export type SearchHit = z.output<typeof hitSchema>;
export type SearchResults = z.output<typeof resultsSchema>;

export const searchApi = {
  search: (workspaceId: string, text: string) =>
    contractRequest(resultsSchema, `/api/workspaces/${encodeURIComponent(workspaceId)}/search`, {
      query: { [SEARCH_PARAM]: text },
    }),
};
