import type { OperationAccess } from "@khizana/shared/host";
import type { McpKeyIssuer } from "../modules/mcp/core/ports";
import { auth } from "./auth";
import { API_KEY_SCOPE_STATEMENT, type ApiKeyScope } from "./auth-api-keys";

// Compiles only while every operation access is also an API key scope.
function keyScopes(scopes: readonly OperationAccess[]): ApiKeyScope[] {
  return [...scopes];
}

/** Keys for MCP connections, made server-side so they can carry scopes; never on a browser session. */
export function createBetterAuthKeyIssuer(): McpKeyIssuer {
  return {
    async issue({ userId, name, scopes, expiresInSeconds }) {
      const created = await auth.api.createApiKey({
        body: {
          userId,
          name,
          expiresIn: expiresInSeconds,
          permissions: { [API_KEY_SCOPE_STATEMENT]: keyScopes(scopes) },
        },
      });
      return { keyId: created.id, key: created.key };
    },
    async revoke({ userId, keyId }) {
      await auth.api.updateApiKey({ body: { keyId, userId, enabled: false } });
    },
  };
}
