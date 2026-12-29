import type { HostPermission } from "@khizana/shared/host";
import type { GrantView } from "./context";
import { PermissionNotGrantedError } from "./errors";

export function createGrantView(granted: readonly HostPermission[]): GrantView {
  const grantedSet = new Set(granted);
  return { has: (permission) => grantedSet.has(permission) };
}

export function requirePermission(grants: GrantView, permission: HostPermission): void {
  if (!grants.has(permission)) throw new PermissionNotGrantedError(permission);
}
