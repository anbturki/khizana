"use client";

import { createQueryKeyFactory } from "@anbase/query";
import type { WorkspaceRole } from "@khizana/shared/host";
import type { DataOf } from "@/lib/contract-fetch";
import { useApiMutation, useApiQuery } from "@/lib/query";
import { type CreatedWorkspace, type InviteInput, workspacesApi } from "./api";

export const memberKeys = createQueryKeyFactory("workspace-members");
export const invitationKeys = createQueryKeyFactory("workspace-invitations");

export function useWorkspaceMembers(workspaceId: string) {
  return useApiQuery<DataOf<typeof workspacesApi.members>>({
    queryKey: memberKeys.detail(workspaceId),
    queryFn: () => workspacesApi.members(workspaceId),
  });
}

export function useWorkspaceInvitations(workspaceId: string) {
  return useApiQuery<DataOf<typeof workspacesApi.invitations>>({
    queryKey: invitationKeys.detail(workspaceId),
    queryFn: () => workspacesApi.invitations(workspaceId),
  });
}

export function useCreateWorkspace() {
  return useApiMutation<CreatedWorkspace, string>({
    mutationFn: workspacesApi.create,
  });
}

export function useInviteMember(workspaceId: string) {
  return useApiMutation<unknown, InviteInput>({
    mutationFn: (input) => workspacesApi.invite(workspaceId, input),
    invalidateKeys: [invitationKeys.detail(workspaceId)],
  });
}

export interface RoleChange {
  readonly memberId: string;
  readonly role: WorkspaceRole;
}

export function useChangeMemberRole(workspaceId: string) {
  return useApiMutation<unknown, RoleChange>({
    mutationFn: ({ memberId, role }) => workspacesApi.changeRole(workspaceId, memberId, role),
    invalidateKeys: [memberKeys.detail(workspaceId)],
  });
}

export function useRemoveMember(workspaceId: string) {
  return useApiMutation<unknown, string>({
    mutationFn: (memberId) => workspacesApi.removeMember(workspaceId, memberId),
    invalidateKeys: [memberKeys.detail(workspaceId)],
  });
}

export function useLeaveWorkspace(workspaceId: string) {
  return useApiMutation<unknown, void>({
    mutationFn: () => workspacesApi.leave(workspaceId),
  });
}
