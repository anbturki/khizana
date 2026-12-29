import { ACCESS_MIN_ROLE, ROLE_RANK, type WorkspaceRole } from "@khizana/shared/host";

export const ACCESS_LEVELS = ["read", "read_write"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/** What a member's role lets them do in an app they can open: every operation's access is gated by role. */
export function accessLevel(role: WorkspaceRole): AccessLevel {
  const canWrite = ROLE_RANK[role] >= ROLE_RANK[ACCESS_MIN_ROLE.write];
  return canWrite ? "read_write" : "read";
}
