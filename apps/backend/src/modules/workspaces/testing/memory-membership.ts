import { ForbiddenError, NotFoundError } from "@anbase/errors";
import { type Membership, type MembershipPort, meetsRole } from "../core/membership-port";

export interface MemoryMembership extends MembershipPort {
  add(membership: Membership): void;
  remove(workspaceId: string, userId: string): void;
}

function key(workspaceId: string, userId: string): string {
  return JSON.stringify([workspaceId, userId]);
}

export function createMemoryMembership(initial: readonly Membership[] = []): MemoryMembership {
  const memberships = new Map<string, Membership>();
  const add = (membership: Membership) => {
    memberships.set(key(membership.workspaceId, membership.userId), membership);
  };
  initial.forEach(add);

  return {
    async require({ workspaceId, userId, minRole }) {
      const membership = memberships.get(key(workspaceId, userId));
      if (membership === undefined) throw new NotFoundError();
      if (!meetsRole(membership.role, minRole)) throw new ForbiddenError();
      return membership;
    },
    add,
    remove(workspaceId, userId) {
      memberships.delete(key(workspaceId, userId));
    },
  };
}
