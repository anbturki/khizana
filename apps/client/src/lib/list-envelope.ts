import { z } from "zod";

/** The api's list shape (@anbase/db's ListEnvelope): one page of `data` and the cursor after it. */
export function listEnvelope<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    hasMore: z.boolean(),
    nextCursor: z.string().nullable(),
  });
}
