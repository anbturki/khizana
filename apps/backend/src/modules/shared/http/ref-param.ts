import { parseRef } from "@khizana/shared/host";
import { z } from "zod";

const REF_URI_MAX_CHARS = 1_024;

export const refParam = z
  .string()
  .max(REF_URI_MAX_CHARS)
  .transform((uri, ctx) => {
    const ref = parseRef(uri);
    if (ref === null) {
      ctx.addIssue({ code: "custom", message: "This is not a reference." });
      return z.NEVER;
    }
    return ref;
  });
