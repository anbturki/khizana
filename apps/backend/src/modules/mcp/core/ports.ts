import type { OperationAccess } from "@khizana/shared/host";
import type { McpPrincipal } from "./principal";

export const MCP_AUTHENTICATOR_KINDS = ["api_key"] as const;
export type McpAuthenticatorKind = (typeof MCP_AUTHENTICATOR_KINDS)[number];

export interface McpAuthenticator {
  /** Null for a missing, unknown, expired, revoked or unbound credential: the caller learns which from nothing. */
  authenticate(request: Request): Promise<McpPrincipal | null>;
}

export const MCP_CONNECTION_STORE_KINDS = ["postgres"] as const;
export type McpConnectionStoreKind = (typeof MCP_CONNECTION_STORE_KINDS)[number];

export interface McpConnection {
  readonly id: string;
  readonly workspaceId: string;
  readonly userId: string;
  readonly apiKeyId: string;
  readonly name: string;
  readonly scopes: readonly OperationAccess[];
  /** Null reaches every app the member may open. */
  readonly miniApps: readonly string[] | null;
  readonly createdAt: Date;
  readonly revokedAt: Date | null;
}

export interface McpConnectionListing extends McpConnection {
  readonly lastUsedAt: Date | null;
}

export type NewMcpConnection = Pick<
  McpConnection,
  "workspaceId" | "userId" | "apiKeyId" | "name" | "scopes" | "miniApps"
>;

export interface McpConnectionOwner {
  readonly workspaceId: string;
  readonly userId: string;
}

export interface RevokeMcpConnection extends McpConnectionOwner {
  readonly connectionId: string;
  readonly revokedBy: string;
  readonly at: Date;
}

export interface McpConnectionRepository {
  insert(connection: NewMcpConnection): Promise<McpConnection>;
  findActiveByApiKey(apiKeyId: string): Promise<McpConnection | null>;
  countActive(owner: McpConnectionOwner): Promise<number>;
  listActive(owner: McpConnectionOwner): Promise<readonly McpConnectionListing[]>;
  /** Null when no unrevoked connection of this member has that id. */
  revoke(input: RevokeMcpConnection): Promise<McpConnection | null>;
}

export interface IssuedKey {
  readonly keyId: string;
  /** Shown to the member once; only its hash is stored. */
  readonly key: string;
}

export interface IssueKeyInput {
  readonly userId: string;
  readonly name: string;
  readonly scopes: readonly OperationAccess[];
  readonly expiresInSeconds: number;
}

export interface McpKeyIssuer {
  issue(input: IssueKeyInput): Promise<IssuedKey>;
  /** Disables the key; its connection row is what the gateway checks first. */
  revoke(input: { readonly userId: string; readonly keyId: string }): Promise<void>;
}

export const MCP_RATE_LIMITER_KINDS = ["postgres"] as const;
export type McpRateLimiterKind = (typeof MCP_RATE_LIMITER_KINDS)[number];
