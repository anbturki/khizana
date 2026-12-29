import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { ROLE_RANK, type WorkspaceRole } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import { type Membership, type MembershipPort, meetsRole } from "./membership-port";

function capped(role: WorkspaceRole, cap: WorkspaceRole | undefined): WorkspaceRole {
  if (cap === undefined) return role;
  return ROLE_RANK[cap] < ROLE_RANK[role] ? cap : role;
}

/**
 * NotFound for a caller outside the workspace, including an actor with no user; Forbidden below
 * `minRole`. A call with a role cap gets the member's role lowered to it before either check.
 */
export async function requireMember(
  membership: MembershipPort,
  ctx: CallContext,
  minRole: WorkspaceRole,
): Promise<Membership> {
  const userId = ctx.actor.userId;
  if (userId === null) throw new NotFoundError();
  const member = await membership.require({ workspaceId: ctx.workspaceId, userId, minRole });
  const role = capped(member.role, ctx.roleCap);
  if (!meetsRole(role, minRole)) throw new ForbiddenError();
  return { ...member, role };
}
