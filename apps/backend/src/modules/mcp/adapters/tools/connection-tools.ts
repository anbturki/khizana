import { MCP_CONNECTION_KINDS, OPERATION_ACCESS, PLATFORM_APP } from "@khizana/shared/host";
import { z } from "zod";
import type { McpConnectionUseCases } from "../../core/connection-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { ANY_MEMBER, confirmParam } from "./tool-params";

export const CONNECTION_TOOL_NAMES = {
  list: "platform_list_connections",
  revoke: "platform_revoke_connection",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;

export interface ConnectionToolDeps {
  readonly connections: Pick<McpConnectionUseCases, "listConnections" | "revokeConnection">;
}

function list(deps: ConnectionToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: CONNECTION_TOOL_NAMES.list,
      title: "List connected agents",
      description:
        "Lists the agents the user has connected to this workspace, this one included, with " +
        "what each may do and when it was last used. Use it when the user asks which agents " +
        "can reach their data, or before revoking one. No key is ever shown.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({
        items: z.array(
          z.object({
            id: z.string(),
            kind: z.enum(MCP_CONNECTION_KINDS),
            name: z.string(),
            scopes: z.array(z.enum(OPERATION_ACCESS)),
            miniApps: z.array(z.string()).nullable().describe("Null reaches every app."),
            createdAt: z.string(),
            lastUsedAt: z.string().nullable(),
            current: z.boolean().describe("True for the connection you are using now."),
          }),
        ),
      }),
    },
    async (ctx) => {
      const listed = await deps.connections.listConnections(ctx.call);
      const items = listed.map((connection) => ({
        ...connection,
        scopes: [...connection.scopes],
        miniApps: connection.miniApps === null ? null : [...connection.miniApps],
        lastUsedAt: connection.lastUsedAt ?? null,
        current: connection.id === ctx.principal.connectionId,
      }));
      return { output: { items }, refs: [] };
    },
  );
}

function revoke(deps: ConnectionToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: CONNECTION_TOOL_NAMES.revoke,
      title: "Disconnect an agent",
      description:
        "Disconnects one of the user's connected agents for good: its key stops working at " +
        `once. Use it when the user asks to remove an agent listed by ${CONNECTION_TOOL_NAMES.list}; ` +
        "revoking the current connection ends this conversation's access. Needs confirm: true.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: true,
      idempotent: false,
      input: z
        .object({
          connectionId: z.uuid().describe("The connection's id."),
          confirm: confirmParam,
        })
        .strict(),
      output: z.object({ connectionId: z.string(), revoked: z.boolean() }),
    },
    async (ctx, input) => {
      await deps.connections.revokeConnection(ctx.call, { connectionId: input.connectionId });
      return { output: { connectionId: input.connectionId, revoked: true }, refs: [] };
    },
  );
}

export function createConnectionTools(deps: ConnectionToolDeps): readonly McpTool[] {
  return [list(deps), revoke(deps)];
}
