import type { WorkspaceRole } from "@khizana/shared/host";
import type { WorkspaceDirectoryPort } from "../core/directory-port";

function unwired(): never {
  throw new Error("The workspace directory is not wired in this test.");
}

/** For a host test that never reaches the workspace routes. */
export function createUnwiredDirectory(): WorkspaceDirectoryPort {
  return {
    listForUser: async () => unwired(),
    find: async () => unwired(),
    listMembers: async () => unwired(),
    findMember: async () => unwired(),
    create: async () => unwired(),
    invite: async () => unwired(),
    changeRole: async () => unwired(),
    removeMember: async () => unwired(),
    leave: async () => unwired(),
  };
}

export interface DirectoryMember {
  readonly workspaceId: string;
  readonly userId: string;
  readonly role: WorkspaceRole;
}

/** Answers only which workspaces a user belongs to; every other call is unwired. */
export function createMembershipListingDirectory(
  members: readonly DirectoryMember[],
): WorkspaceDirectoryPort {
  return {
    ...createUnwiredDirectory(),
    listForUser: async (userId) => ({
      items: members
        .filter((entry) => entry.userId === userId)
        .map((entry) => ({
          id: entry.workspaceId,
          name: entry.workspaceId,
          createdAt: new Date(0),
          role: entry.role,
        })),
      hasMore: false,
      nextCursor: null,
    }),
  };
}
