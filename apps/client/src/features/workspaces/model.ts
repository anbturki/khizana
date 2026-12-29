import { ROLE_RANK, WORKSPACE_ROLES, type WorkspaceRole } from "@khizana/shared/host";

// The api names a user's own workspace `personal-<user id>`
// (PERSONAL_ORGANIZATION in apps/backend/src/lib/auth-organization.ts).
const PERSONAL_SLUG_PREFIX = "personal-";
// better-auth stores several roles comma-joined.
const ROLE_SEPARATOR = ",";

export interface WorkspaceSummary {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
}

export interface CurrentWorkspace extends WorkspaceSummary {
  readonly role: WorkspaceRole;
  readonly personal: boolean;
}

export function personalSlug(userId: string): string {
  return `${PERSONAL_SLUG_PREFIX}${userId}`;
}

export function isWorkspaceRole(value: string): value is WorkspaceRole {
  const roles: readonly string[] = WORKSPACE_ROLES;
  return roles.includes(value);
}

/** The highest-ranked known role in a stored role string, or null when none is known. */
export function highestRole(stored: string): WorkspaceRole | null {
  const known = stored
    .split(ROLE_SEPARATOR)
    .map((role) => role.trim())
    .filter(isWorkspaceRole);
  let best: WorkspaceRole | null = null;
  for (const role of known) {
    if (best === null || ROLE_RANK[role] > ROLE_RANK[best]) best = role;
  }
  return best;
}

/** Roles an actor may hand out: never above their own. */
export function assignableRoles(actor: WorkspaceRole): WorkspaceRole[] {
  return WORKSPACE_ROLES.filter((role) => ROLE_RANK[role] <= ROLE_RANK[actor]);
}

export function canManageMembers(actor: WorkspaceRole): boolean {
  return ROLE_RANK[actor] >= ROLE_RANK.editor;
}

export function canManageApps(actor: WorkspaceRole): boolean {
  return actor === "owner";
}

/** Whether `actor` may change or remove another member holding `target`: never one ranked above. */
export function canChangeMember(actor: WorkspaceRole, target: WorkspaceRole): boolean {
  return canManageMembers(actor) && ROLE_RANK[actor] >= ROLE_RANK[target];
}

/** Where `/` sends a signed-in user: their own workspace, else the first they belong to. */
export function homeWorkspace(
  workspaces: readonly WorkspaceSummary[],
  userId: string,
): WorkspaceSummary | null {
  const own = workspaces.find((workspace) => workspace.slug === personalSlug(userId));
  return own ?? workspaces[0] ?? null;
}
