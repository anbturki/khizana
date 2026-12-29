"use client";

import type { DataOf } from "@/lib/contract-fetch";
import { useApiMutation, useApiQuery } from "@/lib/query";
import { agentsApi, type CreateConnectionInput, type CreatedConnection } from "./api";
import { connectionKeys } from "./keys";

export { connectionKeys };

export function useConnections(workspaceId: string) {
  return useApiQuery<DataOf<typeof agentsApi.list>>({
    queryKey: connectionKeys.detail(workspaceId),
    queryFn: () => agentsApi.list(workspaceId),
  });
}

export function useCreateConnection(workspaceId: string) {
  return useApiMutation<CreatedConnection, CreateConnectionInput>({
    mutationFn: (input) => agentsApi.create(workspaceId, input),
    invalidateKeys: [connectionKeys.detail(workspaceId)],
  });
}

export function useRevokeConnection(workspaceId: string) {
  return useApiMutation<unknown, string>({
    mutationFn: (connectionId) => agentsApi.revoke(workspaceId, connectionId),
    invalidateKeys: [connectionKeys.detail(workspaceId)],
  });
}
