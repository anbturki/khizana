// Modern: 2026-07-28, per-request `_meta`. Legacy: the `initialize` revisions, served without a
// session id, which the 2026-07-28 versioning page allows a dual-era server.

export const MODERN_VERSIONS = ["2026-07-28"] as const;
export const LEGACY_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
export type ModernVersion = (typeof MODERN_VERSIONS)[number];
export type LegacyVersion = (typeof LEGACY_VERSIONS)[number];
/** 2025-06-18 added structured tool output and resource links to tool results. */
export const STRUCTURED_LEGACY_VERSIONS = [
  "2025-11-25",
  "2025-06-18",
] as const satisfies readonly LegacyVersion[];
export const SUPPORTED_VERSIONS = [...MODERN_VERSIONS, ...LEGACY_VERSIONS] as const;
export const LATEST_LEGACY_VERSION: LegacyVersion = LEGACY_VERSIONS[0];
/** 2025-11-25 transports: a server that cannot tell the version assumes 2025-03-26. */
export const HEADERLESS_LEGACY_VERSION: LegacyVersion = "2025-03-26";

export const JSON_RPC_VERSION = "2.0";

export const JSON_RPC_ERRORS = {
  parseError: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internalError: -32603,
  headerMismatch: -32020,
  unsupportedProtocolVersion: -32022,
  // Application-defined, outside the JSON-RPC reserved range (2026-07-28 basic, error codes).
  rateLimited: -31_000,
  unauthenticated: -31_001,
  forbiddenOrigin: -31_002,
} as const;

export const MCP_METHODS = {
  discover: "server/discover",
  initialize: "initialize",
  ping: "ping",
  toolsList: "tools/list",
  toolsCall: "tools/call",
} as const;

export const MCP_HEADERS = {
  protocolVersion: "mcp-protocol-version",
  method: "mcp-method",
  name: "mcp-name",
  origin: "origin",
  retryAfter: "retry-after",
  authenticate: "www-authenticate",
  allow: "allow",
  contentType: "content-type",
  userAgent: "user-agent",
} as const;

export const META_KEYS = {
  protocolVersion: "io.modelcontextprotocol/protocolVersion",
  clientCapabilities: "io.modelcontextprotocol/clientCapabilities",
  clientInfo: "io.modelcontextprotocol/clientInfo",
  serverInfo: "io.modelcontextprotocol/serverInfo",
} as const;

export const RESULT_TYPE_COMPLETE = "complete";
export const CACHE_SCOPE_PRIVATE = "private";
export const TOOL_LIST_TTL_MS = 60_000;
export const DISCOVER_TTL_MS = 3_600_000;

/** `Mcp-Name: =?base64?<value>?=` (2026-07-28 streamable-http, value encoding). */
export const BASE64_SENTINEL = { prefix: "=?base64?", suffix: "?=" } as const;

export const HTTP_STATUS = {
  ok: 200,
  accepted: 202,
  badRequest: 400,
  unauthorized: 401,
  forbidden: 403,
  notFound: 404,
  methodNotAllowed: 405,
  payloadTooLarge: 413,
  tooManyRequests: 429,
  internalError: 500,
} as const;

export const JSON_CONTENT_TYPE = "application/json";
export const CONTENT_TYPES = { text: "text", resourceLink: "resource_link" } as const;
export const BEARER_CHALLENGE = 'Bearer realm="khizana"';
export const MCP_ALLOWED_METHODS = "POST";
