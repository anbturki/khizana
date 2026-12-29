import type { KeysetPage } from "@anbase/db";
import type { HostLimits, WorkspaceRole } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import type { AuditFeedPort, AuditRecord } from "./audit-port";

const VIEWER: WorkspaceRole = "viewer";

export interface ActivityQuery {
  readonly cursor?: string;
  readonly limit?: number;
}

export interface ActivityItem extends Omit<AuditRecord, "occurredAt"> {
  readonly at: Date;
}

export interface ActivityUseCaseDeps {
  readonly membership: MembershipPort;
  readonly feed: AuditFeedPort;
  readonly limits: Pick<HostLimits, "activityPageSize" | "activityMaxPageSize">;
}

function toActivityItem({ occurredAt, ...record }: AuditRecord): ActivityItem {
  return { ...record, at: occurredAt };
}

export function createActivityUseCases(deps: ActivityUseCaseDeps) {
  const { limits } = deps;

  /** Newest first. Any member may read it; it carries no reasons, summaries or request ids. */
  async function listActivity(
    ctx: CallContext,
    query: ActivityQuery,
  ): Promise<KeysetPage<ActivityItem>> {
    await requireMember(deps.membership, ctx, VIEWER);
    const requested = query.limit ?? limits.activityPageSize;
    const limit = Math.min(requested, limits.activityMaxPageSize);
    const page = await deps.feed.list({
      workspaceId: ctx.workspaceId,
      cursor: query.cursor,
      limit,
    });
    return { ...page, items: page.items.map(toActivityItem) };
  }

  return { listActivity };
}

export type ActivityUseCases = ReturnType<typeof createActivityUseCases>;
