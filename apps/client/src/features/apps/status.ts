import {
  type EffectiveStatus,
  isRemovedStatus,
  type MiniAppAccent,
  NEEDS_CONSENT,
  type RemovedInstallationStatus,
} from "@khizana/shared/host";
import type { CatalogEntry, Installation } from "./api";

export const INSTALLED = "installed" satisfies EffectiveStatus;
export const NOT_INSTALLED = "uninstalled" satisfies EffectiveStatus;

export const PURGE_PENDING = "purge_pending" satisfies EffectiveStatus;

export type InstalledStatus = Exclude<EffectiveStatus, RemovedInstallationStatus>;

/** False for an app never installed here, uninstalled, or whose data is being or was deleted. */
export function isInstalled(
  installation: Installation | undefined,
): installation is Installation & { readonly status: InstalledStatus } {
  return installation !== undefined && !isRemovedStatus(installation.status);
}

export const LAUNCHER_STATES = { open: "open", needsAccess: "needs_access" } as const;
export type LauncherState = (typeof LAUNCHER_STATES)[keyof typeof LAUNCHER_STATES];

export interface LauncherApp {
  readonly app: string;
  readonly name: string;
  readonly icon: string;
  readonly accent: MiniAppAccent;
  readonly state: LauncherState;
}

const ALL_MEMBERS = "all_members" satisfies Installation["audience"];

function launcherState(installation: Installation, canManage: boolean): LauncherState | null {
  if (installation.shown) return LAUNCHER_STATES.open;
  if (installation.status !== NEEDS_CONSENT) return null;
  const visibleToCaller = canManage || installation.audience === ALL_MEMBERS;
  return visibleToCaller ? LAUNCHER_STATES.needsAccess : null;
}

/**
 * The apps on the caller's home screen, in catalog order: the ones they can open, plus the ones
 * waiting for an owner to grant what a new version asks for.
 */
export function launcherApps(
  catalog: readonly CatalogEntry[],
  installations: readonly Installation[],
  canManage: boolean,
): LauncherApp[] {
  const byApp = new Map(installations.map((installation) => [installation.app, installation]));
  const apps: LauncherApp[] = [];
  for (const entry of catalog) {
    const installation = byApp.get(entry.app);
    if (installation === undefined) continue;
    const state = launcherState(installation, canManage);
    if (state === null) continue;
    apps.push({ app: entry.app, name: entry.name, icon: entry.icon, accent: entry.accent, state });
  }
  return apps;
}

const REQUIRED_POLICY = "required" satisfies Installation["activationPolicy"];
export const HOME_CHOICES = { show: "shown", hide: "hidden" } as const;

/** The choice a member can make about an app on their home screen; null when they have none. */
export function homeChoice(installation: Installation): Installation["memberChoice"] {
  const choosable = installation.accessible && installation.activationPolicy !== REQUIRED_POLICY;
  if (!choosable) return null;
  return installation.shown ? HOME_CHOICES.hide : HOME_CHOICES.show;
}
