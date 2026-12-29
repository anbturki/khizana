import {
  ACTOR_KINDS,
  AUDIT_RESULTS,
  AUDIT_SOURCES,
  agentIdentitySchema,
} from "@khizana/shared/host";
import { z } from "zod";
import { contractRequest } from "@/lib/contract-fetch";
import { listEnvelope } from "@/lib/list-envelope";

export const ACTIVITY_PAGE_SIZE = 50;

const activityItemSchema = z.object({
  id: z.string(),
  at: z.string(),
  actor: z.object({ kind: z.enum(ACTOR_KINDS), id: z.string().nullable(), label: z.string() }),
  action: z.string(),
  app: z.string(),
  target: z.object({ kind: z.string(), id: z.string() }).nullable(),
  result: z.enum(AUDIT_RESULTS),
  source: z.enum(AUDIT_SOURCES),
  // Client-reported display text: one malformed value must not hide the whole feed.
  agent: agentIdentitySchema.nullable().catch(null),
});

const activityPageSchema = listEnvelope(activityItemSchema);

export type ActivityItem = z.output<typeof activityItemSchema>;
export type ActivityPage = z.output<typeof activityPageSchema>;

export const activityApi = {
  page: (workspaceId: string, cursor: string | undefined) =>
    contractRequest(
      activityPageSchema,
      `/api/workspaces/${encodeURIComponent(workspaceId)}/activity`,
      { query: { cursor, limit: ACTIVITY_PAGE_SIZE } },
    ),
};
