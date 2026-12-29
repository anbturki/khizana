import { OPERATION_ACCESS } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { McpConnectionUseCases } from "../../core/connection-use-cases";
import { MCP_LIMITS } from "../../core/limits";

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const CACHE_CONTROL = "cache-control";
// The response carries a key shown once: no cache may keep it.
const NO_STORE = "no-store";

const createBody = z.object({
  name: z.string().trim().min(1).max(MCP_LIMITS.connectionNameChars),
  scopes: z
    .array(z.enum(OPERATION_ACCESS))
    .min(1)
    .max(OPERATION_ACCESS.length)
    .refine((scopes) => new Set(scopes).size === scopes.length, "Each scope once."),
  miniApps: z
    .array(z.string().min(1).max(MCP_LIMITS.appIdChars))
    .min(1)
    .max(MCP_LIMITS.miniAppsPerConnection)
    .optional(),
});

const connectionParams = workspaceParams.extend({ connectionId: z.uuid() });

export interface ConnectionRoutesDeps {
  readonly connections: McpConnectionUseCases;
  readonly caller: CallerPluginOptions;
}

/** Settings, Connected agents: the member's own MCP connections in one workspace. */
export function connectionRoutes(deps: ConnectionRoutesDeps) {
  const { connections } = deps;
  return new Elysia({ prefix: "/api/workspaces/:workspaceId" })
    .use(callerPlugin(deps.caller))
    .post(
      "/mcp-connections",
      async ({ caller, params: { workspaceId }, body, set }) => {
        const created = await connections.createConnection(inWorkspace(caller, workspaceId), body);
        set.status = HTTP_CREATED;
        set.headers[CACHE_CONTROL] = NO_STORE;
        return created;
      },
      { params: workspaceParams, body: createBody },
    )
    .get(
      "/mcp-connections",
      async ({ caller, params: { workspaceId } }) => ({
        items: await connections.listConnections(inWorkspace(caller, workspaceId)),
      }),
      { params: workspaceParams },
    )
    .delete(
      "/mcp-connections/:connectionId",
      async ({ caller, params: { workspaceId, connectionId }, set }) => {
        await connections.revokeConnection(inWorkspace(caller, workspaceId), { connectionId });
        set.status = HTTP_NO_CONTENT;
      },
      { params: connectionParams },
    );
}
