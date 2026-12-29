import type { MemberHomes } from "../core/member-homes";

export interface MemoryMemberHomes extends MemberHomes {
  /** Every home removed, as `workspace/member`. */
  readonly removed: readonly string[];
}

export function createMemoryMemberHomes(): MemoryMemberHomes {
  const removed: string[] = [];
  return {
    removed,
    async removeHome(workspaceId, memberId) {
      removed.push(`${workspaceId}/${memberId}`);
    },
  };
}
