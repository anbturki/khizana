"use client";

import { useWorkspaceMembers } from "./hooks";
import { useWorkspace } from "./workspace-context";

export interface MemberName {
  readonly isYou: boolean;
  readonly name: string | null;
}

/** Looks up a member by user id: the signed-in user is "you", others by the name they joined with. */
export function useMemberName(): (userId: string) => MemberName {
  const { workspace, user } = useWorkspace();
  const members = useWorkspaceMembers(workspace.id);
  const byUser = new Map((members.data?.data ?? []).map((member) => [member.userId, member.name]));
  return (userId) => {
    if (userId === user.id) return { isYou: true, name: user.name === "" ? user.email : user.name };
    return { isYou: false, name: byUser.get(userId) ?? null };
  };
}
