import type { HostPermission } from "@khizana/shared/host";
import type { CatalogEntry, Installation } from "./api";

export const REQUIRED_STATES = { granted: "granted", new: "new" } as const;
export type RequiredState = (typeof REQUIRED_STATES)[keyof typeof REQUIRED_STATES];

export interface RequiredRow {
  readonly permission: HostPermission;
  readonly state: RequiredState;
}

export interface PermissionChangeSet {
  readonly grant: readonly HostPermission[];
  readonly revoke: readonly HostPermission[];
}

/** Every permission the app's current version requires, each marked granted or new. */
export function requiredRows(entry: CatalogEntry, installation: Installation): RequiredRow[] {
  const missing = new Set<HostPermission>(installation.missingPermissions);
  return entry.permissions.required.map((permission) => ({
    permission,
    state: missing.has(permission) ? REQUIRED_STATES.new : REQUIRED_STATES.granted,
  }));
}

/** The optional permissions the installation holds today. */
export function grantedOptional(entry: CatalogEntry, installation: Installation): HostPermission[] {
  const granted = new Set<HostPermission>(installation.grantedPermissions);
  return entry.permissions.optional.filter((permission) => granted.has(permission));
}

/**
 * What saving the review sends: the missing required permissions plus newly ticked optional
 * ones to grant, and optional ones that were held but are now unticked to revoke.
 */
export function permissionChanges(
  entry: CatalogEntry,
  installation: Installation,
  ticked: readonly HostPermission[],
): PermissionChangeSet {
  const held = new Set<HostPermission>(installation.grantedPermissions);
  const wanted = new Set(ticked);
  const newlyTicked = entry.permissions.optional.filter((p) => wanted.has(p) && !held.has(p));
  const unticked = entry.permissions.optional.filter((p) => !wanted.has(p) && held.has(p));
  return { grant: [...installation.missingPermissions, ...newlyTicked], revoke: unticked };
}

export function hasChanges({ grant, revoke }: PermissionChangeSet): boolean {
  return Boolean(grant.length || revoke.length);
}
