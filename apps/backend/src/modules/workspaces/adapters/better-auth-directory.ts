import { DEFAULT_MEMBERSHIP_GUARD } from "@anbase/auth";
import {
  fetchKeysetPage,
  type KeysetCursorCodec,
  type KeysetDirection,
  keysetOrderBy,
  keysetSeek,
} from "@anbase/db";
import { NotFoundError } from "@anbase/errors";
import type { HostDbExecutor } from "@khizana/db/host";
import { member, organization, user } from "@khizana/db/schemas";
import { ROLE_RANK, WORKSPACE_ROLES, type WorkspaceRole } from "@khizana/shared/host";
import { and, eq } from "drizzle-orm";
import type {
  DirectoryPage,
  Invitation,
  WorkspaceDirectoryPort,
  WorkspaceMember,
  WorkspaceSummary,
} from "../core/directory-port";
import { withProductErrors } from "./better-auth-errors";

interface ApiCall<B> {
  readonly headers: Headers;
  readonly body: B;
}

/** The part of better-auth's server API this adapter calls, each as the signed-in caller. */
export interface OrganizationApi {
  createOrganization(
    call: ApiCall<{ name: string; slug: string; keepCurrentActiveOrganization: boolean }>,
  ): Promise<{ readonly id: string } | null>;
  createInvitation(
    call: ApiCall<{ email: string; role: WorkspaceRole; organizationId: string }>,
  ): Promise<{ readonly id: string; readonly email: string; readonly expiresAt: Date }>;
  updateMemberRole(
    call: ApiCall<{ memberId: string; role: WorkspaceRole; organizationId: string }>,
  ): Promise<unknown>;
  removeMember(
    call: ApiCall<{ memberIdOrEmail: string; organizationId: string }>,
  ): Promise<unknown>;
  leaveOrganization(call: ApiCall<{ organizationId: string }>): Promise<{ readonly id: string }>;
}

export interface BetterAuthDirectoryOptions {
  readonly api: OrganizationApi;
  readonly db: HostDbExecutor;
  readonly cursors: KeysetCursorCodec;
}

const PAGE_ORDER = "asc" satisfies KeysetDirection;
// better-auth needs a unique slug; Khizana addresses a workspace by its id only.
const SLUG_PREFIX = "workspace-";

const MEMBER_COLUMNS = {
  memberId: member.id,
  userId: member.userId,
  role: member.role,
  joinedAt: member.createdAt,
  name: user.name,
  email: user.email,
};

interface MemberRow {
  readonly memberId: string;
  readonly userId: string;
  readonly role: string;
  readonly joinedAt: Date;
  readonly name: string;
  readonly email: string;
}

const ROLES_HIGHEST_FIRST = [...WORKSPACE_ROLES].sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a]);
// Shown only; the membership guard still refuses a member whose stored role it does not know.
const UNKNOWN_ROLE_SHOWN_AS = "viewer" satisfies WorkspaceRole;

/** better-auth stores several roles comma-joined; the highest known one counts. */
function highestRole(stored: string): WorkspaceRole {
  const separator = DEFAULT_MEMBERSHIP_GUARD.roleSeparator;
  const held = new Set(stored.split(separator).map((role) => role.trim()));
  return ROLES_HIGHEST_FIRST.find((role) => held.has(role)) ?? UNKNOWN_ROLE_SHOWN_AS;
}

export function createBetterAuthDirectory(
  options: BetterAuthDirectoryOptions,
): WorkspaceDirectoryPort {
  const { api, db, cursors } = options;

  function after(page: DirectoryPage) {
    if (page.cursor === undefined) return undefined;
    const cursor = cursors.decode(page.cursor, String);
    if (cursor === null) return undefined;
    return keysetSeek(member.createdAt, member.id, cursor, PAGE_ORDER);
  }

  function cursorOf(row: { readonly memberId: string; readonly joinedAt: Date }): string {
    return cursors.encode({ sortValue: row.joinedAt.toISOString(), id: row.memberId });
  }

  function toMember(row: MemberRow): WorkspaceMember {
    return {
      id: row.memberId,
      userId: row.userId,
      name: row.name,
      email: row.email,
      role: highestRole(row.role),
      joinedAt: row.joinedAt,
    };
  }

  async function findMember(
    workspaceId: string,
    memberId: string,
  ): Promise<WorkspaceMember | null> {
    const [row] = await db
      .select(MEMBER_COLUMNS)
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(and(eq(member.organizationId, workspaceId), eq(member.id, memberId)));
    return row === undefined ? null : toMember(row);
  }

  async function find(workspaceId: string) {
    const [row] = await db
      .select({ id: organization.id, name: organization.name, createdAt: organization.createdAt })
      .from(organization)
      .where(eq(organization.id, workspaceId));
    return row ?? null;
  }

  return {
    async listForUser(userId, page) {
      const result = await fetchKeysetPage(
        (limit) =>
          db
            .select({
              id: organization.id,
              name: organization.name,
              createdAt: organization.createdAt,
              role: member.role,
              memberId: member.id,
              joinedAt: member.createdAt,
            })
            .from(member)
            .innerJoin(organization, eq(organization.id, member.organizationId))
            .where(and(eq(member.userId, userId), after(page)))
            .orderBy(...keysetOrderBy(member.createdAt, member.id, PAGE_ORDER))
            .limit(limit),
        page.limit,
        cursorOf,
      );
      const items = result.items.map(
        (row): WorkspaceSummary => ({
          id: row.id,
          name: row.name,
          createdAt: row.createdAt,
          role: highestRole(row.role),
        }),
      );
      return { ...result, items };
    },

    find,

    async listMembers(workspaceId, page) {
      const result = await fetchKeysetPage(
        (limit) =>
          db
            .select(MEMBER_COLUMNS)
            .from(member)
            .innerJoin(user, eq(user.id, member.userId))
            .where(and(eq(member.organizationId, workspaceId), after(page)))
            .orderBy(...keysetOrderBy(member.createdAt, member.id, PAGE_ORDER))
            .limit(limit),
        page.limit,
        cursorOf,
      );
      return { ...result, items: result.items.map(toMember) };
    },

    findMember: ({ workspaceId, memberId }) => findMember(workspaceId, memberId),

    async create(credentials, input) {
      const created = await withProductErrors(() =>
        api.createOrganization({
          headers: credentials.headers,
          body: {
            name: input.name,
            slug: `${SLUG_PREFIX}${crypto.randomUUID()}`,
            keepCurrentActiveOrganization: true,
          },
        }),
      );
      const workspace = created === null ? null : await find(created.id);
      if (workspace === null) throw new Error("The created workspace could not be read back.");
      return workspace;
    },

    async invite(credentials, input): Promise<Invitation> {
      const invitation = await withProductErrors(() =>
        api.createInvitation({
          headers: credentials.headers,
          body: { email: input.email, role: input.role, organizationId: input.workspaceId },
        }),
      );
      return {
        id: invitation.id,
        email: invitation.email,
        role: input.role,
        expiresAt: invitation.expiresAt,
      };
    },

    async changeRole(credentials, input) {
      await withProductErrors(() =>
        api.updateMemberRole({
          headers: credentials.headers,
          body: { memberId: input.memberId, role: input.role, organizationId: input.workspaceId },
        }),
      );
      const updated = await findMember(input.workspaceId, input.memberId);
      if (updated === null) throw new NotFoundError();
      return updated;
    },

    async removeMember(credentials, ref) {
      await withProductErrors(() =>
        api.removeMember({
          headers: credentials.headers,
          body: { memberIdOrEmail: ref.memberId, organizationId: ref.workspaceId },
        }),
      );
    },

    async leave(credentials, workspaceId) {
      const left = await withProductErrors(() =>
        api.leaveOrganization({
          headers: credentials.headers,
          body: { organizationId: workspaceId },
        }),
      );
      return left.id;
    },
  };
}
