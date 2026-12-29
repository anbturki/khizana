import type { MembershipGuard } from "@anbase/auth";
import type { WorkspaceRole } from "@khizana/shared/host";
import type { MembershipPort } from "../core/membership-port";

/**
 * Workspaces are better-auth organizations, so a workspace id is an organization id. The guard
 * reads the member row on every call and throws NotFound for a non-member, Forbidden below the role.
 */
export function createOrganizationMembership(
  guard: MembershipGuard<WorkspaceRole>,
): MembershipPort {
  return {
    async require({ workspaceId, userId, minRole }) {
      const member = await guard.require({
        organizationId: workspaceId,
        userId,
        minimumRole: minRole,
      });
      return { workspaceId: member.organizationId, userId: member.userId, role: member.role };
    },
  };
}
