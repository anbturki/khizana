import { API_KEY_OWNER_KIND, type ApiKeyVerifierPort, bearerToken } from "@anbase/auth";
import type { Logger } from "@anbase/logger";
import { MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type { McpAuthenticator, McpConnection, McpConnectionRepository } from "../core/ports";
import type { McpPrincipal } from "../core/principal";

export interface ApiKeyAuthenticatorDeps {
  readonly verifier: ApiKeyVerifierPort;
  readonly connections: McpConnectionRepository;
  readonly logger: Logger;
}

const RATE_KEY_PREFIX = "mcp:";

export const MCP_KEY_REFUSALS = {
  noConnection: "no_connection",
  notUserKey: "not_user_key",
} as const;

function principalOf(connection: McpConnection, keyScopes: readonly string[]): McpPrincipal {
  const scopes = connection.scopes.filter((scope) => keyScopes.includes(scope));
  return {
    connectionId: connection.id,
    connectionName: connection.name,
    workspaceId: connection.workspaceId,
    userId: connection.userId,
    scopes: new Set(scopes),
    miniAppScope: connection.miniApps ?? MINI_APP_SCOPE_ALL,
    rateKey: `${RATE_KEY_PREFIX}${connection.apiKeyId}`,
  };
}

/**
 * A key reaches MCP only through its connection row: the row binds it to one workspace and one
 * member, and a key without one (made in the browser, revoked, or whose member is gone) is refused.
 * Scopes are the intersection of the key's and the connection's.
 */
export function createApiKeyAuthenticator(deps: ApiKeyAuthenticatorDeps): McpAuthenticator {
  const { verifier, connections, logger } = deps;

  function refuse(code: string): null {
    logger.info({ code }, "mcp credential refused");
    return null;
  }

  return {
    async authenticate(request) {
      const token = bearerToken(request);
      if (token === null) return null;
      const verified = await verifier.verify(token);
      if (!verified.ok) return refuse(verified.code);
      const { keyId, owner, scopes } = verified.principal;
      if (owner.kind !== API_KEY_OWNER_KIND.user) return refuse(MCP_KEY_REFUSALS.notUserKey);
      const connection = await connections.findActiveByApiKey(keyId);
      const bound = connection !== null && connection.userId === owner.userId;
      if (!bound) return refuse(MCP_KEY_REFUSALS.noConnection);
      return principalOf(connection, scopes);
    },
  };
}
