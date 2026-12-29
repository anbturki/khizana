import { ROLE_RANK, type WorkspaceRole } from "@khizana/shared/host";

export const MEMBERSHIP_KINDS = ["deny_all", "better_auth_organization"] as const;
export type MembershipKind = (typeof MEMBERSHIP_KINDS)[number];

export interface Membership {
  readonly workspaceId: string;
  readonly userId: string;
  readonly role: WorkspaceRole;
}

export interface MembershipRequirement {
  readonly workspaceId: string;
  readonly userId: string;
  readonly minRole: WorkspaceRole;
}

export interface MembershipPort {
  /** NotFoundError when the user is not a member or the workspace is unknown; ForbiddenError below minRole. */
  require(requirement: MembershipRequirement): Promise<Membership>;
}

export function meetsRole(role: WorkspaceRole, minRole: WorkspaceRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}
