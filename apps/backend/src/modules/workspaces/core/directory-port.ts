import type { KeysetPage } from "@anbase/db";
import type { WorkspaceRole } from "@khizana/shared/host";

export const WORKSPACE_DIRECTORY_KINDS = ["better_auth_organization"] as const;
export type WorkspaceDirectoryKind = (typeof WORKSPACE_DIRECTORY_KINDS)[number];

/** Proves the caller to the directory; the core passes it on without reading it. */
export interface DirectoryCredentials {
  readonly headers: Headers;
}

export interface Workspace {
  readonly id: string;
  readonly name: string;
  readonly createdAt: Date;
}

export interface WorkspaceSummary extends Workspace {
  readonly role: WorkspaceRole;
}

export interface WorkspaceMember {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly role: WorkspaceRole;
  readonly joinedAt: Date;
}

export interface Invitation {
  readonly id: string;
  readonly email: string;
  readonly role: WorkspaceRole;
  readonly expiresAt: Date;
}

export interface DirectoryPage {
  readonly cursor?: string;
  readonly limit: number;
}

export interface NewWorkspace {
  readonly name: string;
}

export interface NewInvitation {
  readonly workspaceId: string;
  readonly email: string;
  readonly role: WorkspaceRole;
}

export interface RoleChange {
  readonly workspaceId: string;
  readonly memberId: string;
  readonly role: WorkspaceRole;
}

export interface MemberRef {
  readonly workspaceId: string;
  readonly memberId: string;
}

/**
 * Reads answer for any id without checking the caller: the use case checks membership first.
 * Writes act as the caller the credentials prove, and the directory enforces its own rules too.
 */
export interface WorkspaceDirectoryPort {
  listForUser(userId: string, page: DirectoryPage): Promise<KeysetPage<WorkspaceSummary>>;
  find(workspaceId: string): Promise<Workspace | null>;
  listMembers(workspaceId: string, page: DirectoryPage): Promise<KeysetPage<WorkspaceMember>>;
  findMember(ref: MemberRef): Promise<WorkspaceMember | null>;
  create(credentials: DirectoryCredentials, input: NewWorkspace): Promise<Workspace>;
  invite(credentials: DirectoryCredentials, input: NewInvitation): Promise<Invitation>;
  changeRole(credentials: DirectoryCredentials, input: RoleChange): Promise<WorkspaceMember>;
  removeMember(credentials: DirectoryCredentials, ref: MemberRef): Promise<void>;
  /** The member id the caller had. */
  leave(credentials: DirectoryCredentials, workspaceId: string): Promise<string>;
}
