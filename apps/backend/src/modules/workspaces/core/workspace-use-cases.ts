import type { KeysetPage } from "@anbase/db";
import { NotFoundError } from "@anbase/errors";
import { type HostLimits, PLATFORM_APP, type WorkspaceRole } from "@khizana/shared/host";
import { MEMBER_AUDIT_ACTIONS, WORKSPACE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext, Caller } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type {
  DirectoryCredentials,
  Invitation,
  NewWorkspace,
  WorkspaceDirectoryPort,
  WorkspaceMember,
  WorkspaceSummary,
} from "./directory-port";
import type { WorkspaceTxScope } from "./member-homes";
import type { MembershipPort } from "./membership-port";
import { requireMember } from "./require-member";

const OWNER: WorkspaceRole = "owner";
const VIEWER: WorkspaceRole = "viewer";
// Editors carry the directory's member management, never above their own rank.
const MANAGE_MEMBERS: WorkspaceRole = "editor";

const TARGET_KINDS = {
  workspace: "workspace",
  invitation: "invitation",
  member: "member",
} as const;

export interface PageInput {
  readonly cursor?: string;
  readonly limit?: number;
}

export interface InviteInput {
  readonly email: string;
  readonly role: WorkspaceRole;
}

export interface RoleInput {
  readonly memberId: string;
  readonly role: WorkspaceRole;
}

export interface MemberInput {
  readonly memberId: string;
}

export interface WorkspaceUseCaseDeps {
  readonly membership: MembershipPort;
  readonly directory: WorkspaceDirectoryPort;
  readonly uow: UnitOfWork<WorkspaceTxScope>;
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
  readonly limits: Pick<HostLimits, "directoryPageSize" | "directoryMaxPageSize">;
}

function target(kind: keyof typeof TARGET_KINDS, id: string): AuditTarget {
  return { kind: TARGET_KINDS[kind], id };
}

const NO_WORKSPACES: KeysetPage<WorkspaceSummary> = { items: [], hasMore: false, nextCursor: null };

export function createWorkspaceUseCases(deps: WorkspaceUseCaseDeps) {
  const { membership, directory, limits } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  function page(input: PageInput) {
    const requested = input.limit ?? limits.directoryPageSize;
    return { cursor: input.cursor, limit: Math.min(requested, limits.directoryMaxPageSize) };
  }

  async function requireMemberOf(ctx: CallContext, memberId: string): Promise<WorkspaceMember> {
    const found = await directory.findMember({ workspaceId: ctx.workspaceId, memberId });
    if (found === null) throw new NotFoundError();
    return found;
  }

  /** The caller's own workspaces; a caller with no user has none. */
  async function listMine(caller: Caller, input: PageInput): Promise<KeysetPage<WorkspaceSummary>> {
    const { userId } = caller.actor;
    if (userId === null) return NO_WORKSPACES;
    return directory.listForUser(userId, page(input));
  }

  async function create(
    caller: Caller,
    credentials: DirectoryCredentials,
    input: NewWorkspace,
  ): Promise<WorkspaceSummary> {
    return runAudited(
      auditDeps,
      { ...caller, workspaceId: null },
      {
        action: WORKSPACE_AUDIT_ACTIONS.created,
        app: PLATFORM_APP,
        target: null,
        run: async () => {
          const workspace = await directory.create(credentials, input);
          return changed(
            { ...workspace, role: OWNER },
            {
              workspaceId: workspace.id,
              target: target("workspace", workspace.id),
              summary: { after: { name: workspace.name } },
            },
          );
        },
      },
    );
  }

  async function get(ctx: CallContext): Promise<WorkspaceSummary> {
    const member = await requireMember(membership, ctx, VIEWER);
    const workspace = await directory.find(ctx.workspaceId);
    if (workspace === null) throw new NotFoundError();
    return { ...workspace, role: member.role };
  }

  async function listMembers(
    ctx: CallContext,
    input: PageInput,
  ): Promise<KeysetPage<WorkspaceMember>> {
    await requireMember(membership, ctx, VIEWER);
    return directory.listMembers(ctx.workspaceId, page(input));
  }

  async function invite(
    ctx: CallContext,
    credentials: DirectoryCredentials,
    input: InviteInput,
  ): Promise<Invitation> {
    return runAudited(auditDeps, ctx, {
      action: MEMBER_AUDIT_ACTIONS.invited,
      app: PLATFORM_APP,
      target: null,
      run: async () => {
        await requireMember(membership, ctx, MANAGE_MEMBERS);
        const invitation = await directory.invite(credentials, {
          workspaceId: ctx.workspaceId,
          ...input,
        });
        return changed(invitation, {
          target: target("invitation", invitation.id),
          summary: { after: { role: invitation.role } },
        });
      },
    });
  }

  async function changeRole(
    ctx: CallContext,
    credentials: DirectoryCredentials,
    input: RoleInput,
  ): Promise<WorkspaceMember> {
    return runAudited(auditDeps, ctx, {
      action: MEMBER_AUDIT_ACTIONS.roleChanged,
      app: PLATFORM_APP,
      target: target("member", input.memberId),
      run: async () => {
        await requireMember(membership, ctx, MANAGE_MEMBERS);
        const current = await requireMemberOf(ctx, input.memberId);
        if (current.role === input.role) return unchanged(current);
        const updated = await directory.changeRole(credentials, {
          workspaceId: ctx.workspaceId,
          ...input,
        });
        return changed(updated, {
          summary: { before: { role: current.role }, after: { role: updated.role } },
        });
      },
    });
  }

  async function removeMember(
    ctx: CallContext,
    credentials: DirectoryCredentials,
    input: MemberInput,
  ): Promise<void> {
    return runAudited(auditDeps, ctx, {
      action: MEMBER_AUDIT_ACTIONS.removed,
      app: PLATFORM_APP,
      target: target("member", input.memberId),
      run: async (scope) => {
        await requireMember(membership, ctx, MANAGE_MEMBERS);
        const current = await requireMemberOf(ctx, input.memberId);
        await directory.removeMember(credentials, {
          workspaceId: ctx.workspaceId,
          memberId: current.id,
        });
        await scope.memberHomes.removeHome(ctx.workspaceId, current.userId);
        return changed(undefined, { summary: { before: { role: current.role } } });
      },
    });
  }

  async function leave(ctx: CallContext, credentials: DirectoryCredentials): Promise<void> {
    return runAudited(auditDeps, ctx, {
      action: MEMBER_AUDIT_ACTIONS.left,
      app: PLATFORM_APP,
      target: null,
      run: async (scope) => {
        const member = await requireMember(membership, ctx, VIEWER);
        const memberId = await directory.leave(credentials, ctx.workspaceId);
        await scope.memberHomes.removeHome(ctx.workspaceId, member.userId);
        return changed(undefined, {
          target: target("member", memberId),
          summary: { before: { role: member.role } },
        });
      },
    });
  }

  return { listMine, create, get, listMembers, invite, changeRole, removeMember, leave };
}

export type WorkspaceUseCases = ReturnType<typeof createWorkspaceUseCases>;
