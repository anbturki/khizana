import type {
  GrantView,
  MiniAppAudit,
  MiniAppManifest,
  MiniAppMembers,
  MiniAppPorts,
} from "@khizana/host-sdk";
import type {
  ActivationPolicy,
  HostPermission,
  InstallationStatus,
  MemberChoice,
  MiniAppAudience,
  MiniAppSettings,
} from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";
import type { CallContext } from "../../shared/call-context";

export interface Installation {
  readonly id: string;
  readonly workspaceId: string;
  readonly app: string;
  readonly status: InstallationStatus;
  readonly audience: MiniAppAudience;
  readonly activationPolicy: ActivationPolicy;
  readonly settings: MiniAppSettings;
  readonly grantedPermissions: readonly HostPermission[];
  readonly grantedForVersion: string;
  readonly grantedBy: string;
  readonly grantedAt: Date;
  readonly installedVersion: string;
  readonly installedBy: string;
  readonly statusChangedAt: Date;
  /** Set while the status is `purge_pending`: when the data may be deleted. */
  readonly purgeAfter: Date | null;
  readonly purgedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

type StoredFields = "id" | "createdAt" | "updatedAt";
/** A new installation is never purging and was never purged. */
export type NewInstallation = Omit<Installation, StoredFields | "purgeAfter" | "purgedAt">;
export type InstallationPatch = Partial<Omit<Installation, StoredFields | "workspaceId" | "app">>;

export interface InstallationRepository {
  find(workspaceId: string, app: string): Promise<Installation | null>;
  listByWorkspace(workspaceId: string): Promise<readonly Installation[]>;
  /** Throws `ConflictError` when the app is already installed in the workspace. */
  insert(row: NewInstallation): Promise<Installation>;
  /** Throws `NotFoundError` when the workspace has no installation of the app. */
  update(workspaceId: string, app: string, patch: InstallationPatch): Promise<Installation>;
  /** Across workspaces: pending purges whose grace ended at or before `now`, oldest first. */
  listPurgeDue(now: Date, limit: number): Promise<readonly Installation[]>;
}

export interface MemberChoiceRepository {
  find(workspaceId: string, app: string, userId: string): Promise<MemberChoice | null>;
  /** Keyed by app. */
  listForUser(workspaceId: string, userId: string): Promise<ReadonlyMap<string, MemberChoice>>;
  /** Throws `NotFoundError` when the workspace has no installation of the app. */
  upsert(workspaceId: string, app: string, userId: string, choice: MemberChoice): Promise<void>;
  /** Every member's choice about the app; returns how many were removed. */
  removeAllForApp(workspaceId: string, app: string): Promise<number>;
}

export interface MiniAppTxScope {
  readonly installations: InstallationRepository;
  readonly choices: MemberChoiceRepository;
  readonly audit: AuditPort;
}

/**
 * Every port is optional in the host's view: which ones exist depends on the workspace's grant.
 * An installation whose grant misses a required permission is needs_consent and never gets here.
 */
export interface HostPortBinding {
  readonly ports: MiniAppPorts<never, HostPermission>;
  readonly permissions: GrantView;
  readonly audit: MiniAppAudit;
  readonly members: MiniAppMembers;
  /** Ends the request's grant: a port kept past it throws on every call. */
  release(): void;
}

export interface HostPortBindInput {
  readonly granted: readonly HostPermission[];
  readonly manifest: MiniAppManifest<HostPermission, HostPermission>;
  readonly ctx: CallContext;
}

export interface HostPortBinder {
  bind(input: HostPortBindInput): HostPortBinding;
}
