import { HOST_LINK_KINDS, isLinkKind } from "@khizana/shared/host";
import { z } from "zod";

const LINK_KIND_MAX_CHARS = 96;
const CHOICES = `${HOST_LINK_KINDS.join(", ")}, or a kind an app declares, written <app>.<kind>`;

// A string schema with a narrowing transform, not z.custom: MCP renders it as JSON Schema.
export const linkKindParam = z
  .string()
  .max(LINK_KIND_MAX_CHARS)
  .describe(`One of ${CHOICES}.`)
  .transform((value, ctx) => {
    if (isLinkKind(value)) return value;
    ctx.addIssue({ code: "custom", message: `Use one of ${CHOICES}.` });
    return z.NEVER;
  });
