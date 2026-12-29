import { ACCESS_MIN_ROLE, ROLE_RANK, type WorkspaceRole } from "@khizana/shared/host";

/** Whether the role may change pages; the api decides the same way, this only hides controls. */
export function canEdit(role: WorkspaceRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[ACCESS_MIN_ROLE.write];
}
