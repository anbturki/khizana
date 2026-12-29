import type { WorkspaceRole } from "@khizana/shared/host";
import { z } from "zod";
import { MCP_LIMITS } from "../../core/limits";

export const OWNERS_ONLY = "owner" satisfies WorkspaceRole;
export const ANY_MEMBER = "viewer" satisfies WorkspaceRole;

export const FILTER_MAX_CHARS = 128;
export const FILTER_MAX_VALUES = 20;

export const filterList = z.array(z.string().min(1).max(FILTER_MAX_CHARS)).max(FILTER_MAX_VALUES);
export const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

export const appIdParam = z.string().min(1).max(MCP_LIMITS.appIdChars);

export const confirmParam = z
  .literal(true)
  .describe("Must be true: ask the user before calling this tool.");

export function pageLimitParam(maxPageSize: number) {
  return z.number().int().min(1).max(maxPageSize);
}

export function pageOf<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    hasMore: z.boolean(),
    nextCursor: z.string().nullable(),
  });
}

export function isoOrNull(date: Date | null): string | null {
  return date?.toISOString() ?? null;
}
