import { NotFoundError, UnprocessableError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import {
  type McpConnectionKind,
  type OperationAccess,
  PLATFORM_APP,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { MCP_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { type AuditedScope, changed, runAudited } from "../../audit/core/run-audited";
import type { MiniAppCatalog } from "../../mini-apps/core/catalog-port";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import { MCP_LIMITS } from "./limits";
import type {
  McpConnection,
  McpConnectionListing,
  McpConnectionRepository,
  McpKeyIssuer,
} from "./ports";

export const MCP_CONNECTION_TARGET_KIND = "mcp_connection";
const VIEWER: WorkspaceRole = "viewer";

export interface McpConnectionScope extends AuditedScope {
  readonly connections: McpConnectionRepository;
}

export interface McpConnectionUseCaseDeps {
  readonly membership: MembershipPort;
  readonly catalog: MiniAppCatalog;
  readonly keys: McpKeyIssuer;
  /** Reads outside a transaction. */
  readonly connections: McpConnectionRepository;
  readonly uow: UnitOfWork<McpConnectionScope>;
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
  readonly logger: Logger;
}

export interface CreateConnectionInput {
  readonly name: string;
  readonly scopes: readonly OperationAccess[];
  /** Absent reaches every app the member may open. */
  readonly miniApps?: readonly string[];
}

export interface McpConnectionView {
  readonly id: string;
  readonly name: string;
  readonly scopes: readonly OperationAccess[];
  readonly miniApps: readonly string[] | null;
  readonly createdAt: string;
}

export interface McpConnectionListView extends McpConnectionView {
  readonly kind: McpConnectionKind;
  readonly lastUsedAt?: string;
}

export interface CreatedConnection {
  readonly connection: McpConnectionView;
  /** Returned once, never stored or shown again. */
  readonly key: string;
}

function toView(connection: McpConnection): McpConnectionView {
  return {
    id: connection.id,
    name: connection.name,
    scopes: connection.scopes,
    miniApps: connection.miniApps,
    createdAt: connection.createdAt.toISOString(),
  };
}

const API_KEY_KIND = "api_key" satisfies McpConnectionKind;

function toListView(connection: McpConnectionListing): McpConnectionListView {
  return {
    ...toView(connection),
    kind: API_KEY_KIND,
    lastUsedAt: connection.lastUsedAt?.toISOString(),
  };
}

function target(connectionId: string) {
  return { kind: MCP_CONNECTION_TARGET_KIND, id: connectionId };
}

/** Connected agents: each connection is one API key bound to one member of one workspace. */
export function createMcpConnectionUseCases(deps: McpConnectionUseCaseDeps) {
  const { membership, catalog, keys, connections, logger } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  function requireKnownApps(apps: readonly string[]): void {
    const unknown = apps.filter((app) => catalog.get(app) === null);
    if (!unknown.length) return;
    throw new UnprocessableError([
      { path: "miniApps", message: `Unknown apps: ${unknown.join(", ")}.` },
    ]);
  }

  async function requireRoom(workspaceId: string, userId: string): Promise<void> {
    const active = await connections.countActive({ workspaceId, userId });
    if (active < MCP_LIMITS.connectionsPerMember) return;
    const message = `At most ${MCP_LIMITS.connectionsPerMember} connected agents; revoke one first.`;
    throw new UnprocessableError([{ path: "name", message }]);
  }

  async function withdraw(userId: string, keyId: string): Promise<void> {
    await keys.revoke({ userId, keyId }).catch((error: unknown) => {
      logger.error({ err: error, keyId }, "mcp key could not be disabled");
    });
  }

  async function createConnection(
    ctx: CallContext,
    input: CreateConnectionInput,
  ): Promise<CreatedConnection> {
    const member = await requireMember(membership, ctx, VIEWER);
    const miniApps = input.miniApps === undefined ? null : [...new Set(input.miniApps)];
    requireKnownApps(miniApps ?? []);
    await requireRoom(ctx.workspaceId, member.userId);
    const scopes = [...new Set(input.scopes)];

    const issued = await keys.issue({
      userId: member.userId,
      name: input.name,
      scopes,
      expiresInSeconds: MCP_LIMITS.keyLifetimeSeconds,
    });
    try {
      return await runAudited(auditDeps, ctx, {
        action: MCP_AUDIT_ACTIONS.tokenCreated,
        app: PLATFORM_APP,
        target: null,
        run: async (scope) => {
          const connection = await scope.connections.insert({
            workspaceId: ctx.workspaceId,
            userId: member.userId,
            apiKeyId: issued.keyId,
            name: input.name,
            scopes,
            miniApps,
          });
          const created = { connection: toView(connection), key: issued.key };
          const summary = { scopes, miniApps };
          return changed(created, { target: target(connection.id), summary });
        },
      });
    } catch (error) {
      await withdraw(member.userId, issued.keyId);
      throw error;
    }
  }

  async function listConnections(ctx: CallContext): Promise<readonly McpConnectionListView[]> {
    const member = await requireMember(membership, ctx, VIEWER);
    const owner = { workspaceId: ctx.workspaceId, userId: member.userId };
    const listed = await connections.listActive(owner);
    return listed.map(toListView);
  }

  /** Another member's connection, or one already revoked, is NotFound. */
  async function revokeConnection(
    ctx: CallContext,
    input: { readonly connectionId: string },
  ): Promise<void> {
    const member = await requireMember(membership, ctx, VIEWER);
    const revoked = await runAudited(auditDeps, ctx, {
      action: MCP_AUDIT_ACTIONS.tokenRevoked,
      app: PLATFORM_APP,
      target: target(input.connectionId),
      run: async (scope) => {
        const connection = await scope.connections.revoke({
          workspaceId: ctx.workspaceId,
          userId: member.userId,
          connectionId: input.connectionId,
          revokedBy: ctx.actor.id,
          at: deps.clock(),
        });
        if (connection === null) throw new NotFoundError();
        return changed(connection);
      },
    });
    await withdraw(member.userId, revoked.apiKeyId);
  }

  return { createConnection, listConnections, revokeConnection };
}

export type McpConnectionUseCases = ReturnType<typeof createMcpConnectionUseCases>;
