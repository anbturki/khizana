import type { OperationSpec } from "@khizana/host-sdk";
import { mcpToolName } from "@khizana/host-sdk";
import {
  type ActivationPolicy,
  DEFAULT_MINI_APP_ACCENT,
  type EffectiveStatus,
  type HostPermission,
  type MemberChoice,
  type MiniAppAccent,
  type MiniAppAudience,
  type MiniAppSensitivity,
  type MiniAppSettings,
  type WorkspaceRole,
} from "@khizana/shared/host";
import type { CallerApp } from "./caller-apps";
import type { RegisteredMiniApp } from "./catalog-port";
import { missingRequired } from "./grant";

export interface CatalogTool {
  readonly name: string;
  readonly title: string;
  readonly access: OperationSpec["access"];
  readonly destructive: boolean;
}

export interface CatalogEntry {
  readonly app: string;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly icon: string;
  readonly accent: MiniAppAccent;
  readonly version: string;
  readonly sensitivity: MiniAppSensitivity;
  readonly permissions: {
    readonly required: readonly HostPermission[];
    readonly optional: readonly HostPermission[];
  };
  readonly tools: readonly CatalogTool[];
}

export interface InstallationView {
  readonly app: string;
  readonly name: string;
  readonly accent: MiniAppAccent;
  readonly status: EffectiveStatus;
  readonly audience: MiniAppAudience;
  readonly activationPolicy: ActivationPolicy;
  /** Owners only: an app's settings may carry values other members should not read. */
  readonly settings: MiniAppSettings | null;
  readonly grantedPermissions: readonly HostPermission[];
  /** Required permissions the current app version asks for that the grant does not cover. */
  readonly missingPermissions: readonly HostPermission[];
  readonly installedVersion: string;
  readonly availableVersion: string;
  readonly memberChoice: MemberChoice | null;
  readonly accessible: boolean;
  readonly shown: boolean;
  readonly statusChangedAt: string;
  /** When a pending purge may delete the app's data; null when none is pending. */
  readonly purgeAfter: string | null;
}

export interface SurfaceOperation {
  readonly toolName: string;
  readonly spec: OperationSpec;
}

/** What one app contributes to a caller's nav, MCP tool list and Telegram commands. */
export interface AppSurface {
  readonly app: string;
  readonly name: string;
  readonly navLabel: string;
  readonly operations: readonly SurfaceOperation[];
}

function accentOf(miniApp: RegisteredMiniApp): MiniAppAccent {
  return miniApp.manifest.accent ?? DEFAULT_MINI_APP_ACCENT;
}

export function toCatalogEntry(miniApp: RegisteredMiniApp): CatalogEntry {
  const { manifest } = miniApp;
  return {
    app: manifest.id,
    name: manifest.name,
    shortName: manifest.shortName,
    description: manifest.description,
    icon: manifest.icon,
    accent: accentOf(miniApp),
    version: manifest.version,
    sensitivity: manifest.sensitivity,
    permissions: {
      required: manifest.permissions.required,
      optional: manifest.permissions.optional,
    },
    tools: miniApp.operations.map(({ spec }) => ({
      name: mcpToolName(manifest.mcp.toolsPrefix, spec.id),
      title: spec.title,
      access: spec.access,
      destructive: spec.destructive,
    })),
  };
}

const SETTINGS_ROLE: WorkspaceRole = "owner";

export function toInstallationView(callerApp: CallerApp, role: WorkspaceRole): InstallationView {
  const { miniApp, installation } = callerApp;
  return {
    app: installation.app,
    name: miniApp.manifest.name,
    accent: accentOf(miniApp),
    status: callerApp.status,
    audience: installation.audience,
    activationPolicy: installation.activationPolicy,
    settings: role === SETTINGS_ROLE ? installation.settings : null,
    grantedPermissions: installation.grantedPermissions,
    missingPermissions: missingRequired(
      installation.grantedPermissions,
      miniApp.manifest.permissions.required,
    ),
    installedVersion: installation.installedVersion,
    availableVersion: miniApp.manifest.version,
    memberChoice: callerApp.choice,
    accessible: callerApp.accessible,
    shown: callerApp.shown,
    statusChangedAt: installation.statusChangedAt.toISOString(),
    purgeAfter: installation.purgeAfter?.toISOString() ?? null,
  };
}

export function toAppSurface(
  miniApp: RegisteredMiniApp,
  specs: readonly OperationSpec[],
): AppSurface {
  const { manifest } = miniApp;
  return {
    app: manifest.id,
    name: manifest.name,
    navLabel: manifest.ui.navLabel,
    operations: specs.map((spec) => ({
      toolName: mcpToolName(manifest.mcp.toolsPrefix, spec.id),
      spec,
    })),
  };
}
