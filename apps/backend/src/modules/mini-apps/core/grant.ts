import {
  type EffectiveStatus,
  type HostPermission,
  type InstallationStatus,
  NEEDS_CONSENT,
} from "@khizana/shared/host";

export interface GrantedInstallation {
  readonly status: InstallationStatus;
  readonly grantedPermissions: readonly HostPermission[];
}

export function missingRequired(
  granted: readonly HostPermission[],
  required: readonly HostPermission[],
): readonly HostPermission[] {
  const grantedSet = new Set(granted);
  return required.filter((permission) => !grantedSet.has(permission));
}

export function coversRequired(
  granted: readonly HostPermission[],
  required: readonly HostPermission[],
): boolean {
  return !missingRequired(granted, required).length;
}

/** `needs_consent` is derived here on every read and never stored. */
export function effectiveStatus(
  installation: GrantedInstallation,
  required: readonly HostPermission[],
): EffectiveStatus {
  if (installation.status !== "installed") return installation.status;
  if (coversRequired(installation.grantedPermissions, required)) return installation.status;
  return NEEDS_CONSENT;
}
