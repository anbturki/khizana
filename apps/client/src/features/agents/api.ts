import { OPERATION_ACCESS, type OperationAccess } from "@khizana/shared/host";
import { z } from "zod";
import { contractRequest } from "@/lib/contract-fetch";

// The key takes the connection's name, and the auth service allows 32 characters.
export const CONNECTION_NAME_MAX_CHARS = 32;

const connectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  scopes: z.array(z.enum(OPERATION_ACCESS)),
  miniApps: z.array(z.string()).nullish(),
  createdAt: z.string(),
  lastUsedAt: z.string().nullish(),
});

const createdSchema = z.object({ connection: connectionSchema, key: z.string() });
const listSchema = z.object({ items: z.array(connectionSchema) });

export type Connection = z.output<typeof connectionSchema>;
export type CreatedConnection = z.output<typeof createdSchema>;

export interface CreateConnectionInput {
  readonly name: string;
  readonly scopes: readonly OperationAccess[];
  /** Empty means every app the workspace has. */
  readonly miniApps: readonly string[];
}

function connectionsPath(workspaceId: string, connectionId?: string): string {
  const base = `/api/workspaces/${encodeURIComponent(workspaceId)}/mcp-connections`;
  if (connectionId === undefined) return base;
  return `${base}/${encodeURIComponent(connectionId)}`;
}

export const agentsApi = {
  list: (workspaceId: string) => contractRequest(listSchema, connectionsPath(workspaceId)),

  create: (workspaceId: string, { name, scopes, miniApps }: CreateConnectionInput) =>
    contractRequest(createdSchema, connectionsPath(workspaceId), {
      method: "POST",
      body: { name, scopes, miniApps: miniApps.length ? miniApps : undefined },
    }),

  revoke: (workspaceId: string, connectionId: string) =>
    contractRequest(z.unknown(), connectionsPath(workspaceId, connectionId), {
      method: "DELETE",
    }),
};
