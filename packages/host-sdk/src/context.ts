import type { JsonValue } from "@anbase/errors";
import type {
  AuditSource,
  HostPermission,
  MiniAppSettings,
  WorkspaceRole,
} from "@khizana/shared/host";
import type { Actor } from "./actor";
import type { MiniAppPorts, OwnRef } from "./ports";

export interface GrantView {
  has(permission: HostPermission): boolean;
}

export type AuditSummary = Readonly<Record<string, JsonValue>>;

export interface MiniAppAuditInput {
  readonly verb: string;
  readonly target: OwnRef;
  readonly summary?: AuditSummary;
}

export interface MiniAppAudit {
  /** Recorded as action `<app>.<target.kind>.<verb>`. */
  record(input: MiniAppAuditInput): Promise<void>;
}

/** Bound to the call's workspace: an app can ask about no other. */
export interface MiniAppMembers {
  isMember(userId: string): Promise<boolean>;
}

export interface MiniAppContext<R extends HostPermission, P extends HostPermission> {
  readonly workspaceId: string;
  readonly app: string;
  readonly actor: Actor;
  readonly role: WorkspaceRole;
  readonly requestId: string;
  readonly source: AuditSource;
  readonly settings: MiniAppSettings;
  readonly permissions: GrantView;
  /** An optional port is present only when it was granted at the time of the request. */
  readonly ports: MiniAppPorts<R, P>;
  readonly audit: MiniAppAudit;
  readonly members: MiniAppMembers;
}
