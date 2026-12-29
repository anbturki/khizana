import { DEFAULT_MEMBERSHIP_GUARD } from "@anbase/auth";
import type { HostDbExecutor } from "@khizana/db/host";
import { member, user } from "@khizana/db/schemas";
import { ROLE_RANK, WORKSPACE_ROLES, type WorkspaceRole } from "@khizana/shared/host";
import { and, eq, inArray } from "drizzle-orm";
import type { Recipient } from "../core/channel-sender";
import type { LinkedTelegramChats } from "../core/linked-telegram-chats";
import type { RecipientDirectory } from "../core/recipient-directory";

interface MemberRow {
  readonly userId: string;
  readonly role: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

const ROLES_HIGHEST_FIRST = [...WORKSPACE_ROLES].sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a]);

/** better-auth stores several roles comma-joined; null when none is known, as the guard refuses those. */
function highestKnownRole(stored: string): WorkspaceRole | null {
  const held = new Set(stored.split(DEFAULT_MEMBERSHIP_GUARD.roleSeparator).map((r) => r.trim()));
  return ROLES_HIGHEST_FIRST.find((role) => held.has(role)) ?? null;
}

function toRecipient(row: MemberRow, telegram: string | undefined): Recipient | null {
  const role = highestKnownRole(row.role);
  if (role === null) return null;
  const name = row.name.trim();
  // Only an address the member proved is theirs is ever mailed.
  const email = row.emailVerified ? row.email : undefined;
  return {
    userId: row.userId,
    name: name === "" ? row.email : name,
    role,
    addresses: { email, telegram },
  };
}

/** Workspaces are better-auth organizations: a recipient is a `member` row joined to its user. */
export function createBetterAuthRecipients(
  exec: HostDbExecutor,
  telegramChats: LinkedTelegramChats,
): RecipientDirectory {
  return {
    async members(workspaceId, filter) {
      const userIds = filter.userIds;
      if (userIds !== undefined && !userIds.length) return [];
      const rows = await exec
        .select({
          userId: member.userId,
          role: member.role,
          name: user.name,
          email: user.email,
          emailVerified: user.emailVerified,
        })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(
          and(
            eq(member.organizationId, workspaceId),
            userIds === undefined ? undefined : inArray(member.userId, [...userIds]),
          ),
        );
      if (!rows.length) return [];
      const chats = await telegramChats.chatsFor(rows.map((row) => row.userId));
      return rows
        .map((row) => toRecipient(row, chats.get(row.userId)))
        .filter((recipient) => recipient !== null);
    },
  };
}
