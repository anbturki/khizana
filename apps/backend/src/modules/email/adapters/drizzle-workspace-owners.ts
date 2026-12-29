import type { HostDbExecutor } from "@khizana/db/host";
import { member } from "@khizana/db/schemas";
import type { WorkspaceRole } from "@khizana/shared/host";
import { and, asc, eq } from "drizzle-orm";
import type { WorkspaceOwners } from "../application/mail-routes";

const OWNER: WorkspaceRole = "owner";

export function createDrizzleWorkspaceOwners(exec: HostDbExecutor): WorkspaceOwners {
  return {
    async firstOwner(workspaceId) {
      const [row] = await exec
        .select({ userId: member.userId })
        .from(member)
        .where(and(eq(member.organizationId, workspaceId), eq(member.role, OWNER)))
        .orderBy(asc(member.createdAt))
        .limit(1);
      return row?.userId ?? null;
    },
  };
}
