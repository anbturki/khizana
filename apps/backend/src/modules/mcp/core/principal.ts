import type { ActorKind, AgentIdentity, AuditSource, OperationAccess } from "@khizana/shared/host";
import type { CallContext, MiniAppScope } from "../../shared/call-context";

/** Who an authenticated MCP request acts for: one member of one workspace, through one connection. */
export interface McpPrincipal {
  readonly connectionId: string;
  readonly connectionName: string;
  readonly workspaceId: string;
  readonly userId: string;
  readonly scopes: ReadonlySet<OperationAccess>;
  readonly miniAppScope: MiniAppScope;
  /** One per credential, so every isolate counts the same requests. */
  readonly rateKey: string;
}

const MCP_SOURCE = "mcp" satisfies AuditSource;
const MCP_ACTOR_KIND = "mcp_client" satisfies ActorKind;

export function mcpCallContext(
  principal: McpPrincipal,
  requestId: string,
  agent?: AgentIdentity,
): CallContext {
  return {
    actor: {
      kind: MCP_ACTOR_KIND,
      id: principal.connectionId,
      userId: principal.userId,
      label: principal.connectionName,
      agent,
    },
    workspaceId: principal.workspaceId,
    requestId,
    source: MCP_SOURCE,
    miniAppScope: principal.miniAppScope,
  };
}
