import type { AgentIdentity } from "@khizana/shared/host";
import type { McpPrincipal } from "../../core/principal";
import {
  MCP_CALL_OUTCOMES,
  type McpRequestHandler,
  type McpServerInfo,
  type McpToolCall,
} from "../../core/server-port";
import {
  type ClientMessage,
  decodeHeaderValue,
  hasModernMeta,
  initializeParams,
  type JsonRpcId,
  metaOf,
  modernMeta,
  toolCallParams,
} from "./messages";
import {
  CACHE_SCOPE_PRIVATE,
  DISCOVER_TTL_MS,
  HEADERLESS_LEGACY_VERSION,
  HTTP_STATUS,
  JSON_RPC_ERRORS,
  LATEST_LEGACY_VERSION,
  LEGACY_VERSIONS,
  MCP_HEADERS,
  MCP_METHODS,
  META_KEYS,
  MODERN_VERSIONS,
  STRUCTURED_LEGACY_VERSIONS,
  SUPPORTED_VERSIONS,
  TOOL_LIST_TTL_MS,
} from "./protocol";
import {
  callToolResult,
  createToolSerializer,
  errorResponse,
  type ResultFeatures,
  resultResponse,
} from "./wire";

const CAPABILITIES = { tools: { listChanged: false } } as const;
const MODERN_FEATURES: ResultFeatures = { structured: true, modern: true };
const LEGACY_STRUCTURED: readonly string[] = STRUCTURED_LEGACY_VERSIONS;

const MESSAGES = {
  missingMeta: "Every request carries _meta with protocolVersion and clientCapabilities.",
  versionHeader: "The MCP-Protocol-Version header must match _meta.",
  methodHeader: "The Mcp-Method header must match the method.",
  nameHeader: "The Mcp-Name header must match params.name.",
  unsupportedVersion: "Unsupported protocol version",
  invalidCall: "tools/call needs a name and object arguments.",
  methodNotFound: "Method not found",
} as const;

export interface AuthenticatedRequest {
  readonly request: Request;
  readonly id: JsonRpcId;
  readonly message: ClientMessage;
  readonly principal: McpPrincipal;
  readonly requestId: string;
  readonly agent?: AgentIdentity;
}

export interface EraDispatcherOptions {
  readonly handler: McpRequestHandler;
  readonly serverInfo: McpServerInfo;
  readonly instructions: string;
}

function isOneOf(values: readonly string[], value: string | null): value is string {
  return value !== null && values.includes(value);
}

function legacyFeatures(version: string): ResultFeatures {
  return { structured: LEGACY_STRUCTURED.includes(version), modern: false };
}

function unsupportedVersion(id: JsonRpcId, requested: string): Response {
  const data = { supported: [...SUPPORTED_VERSIONS], requested };
  const code = JSON_RPC_ERRORS.unsupportedProtocolVersion;
  return errorResponse(HTTP_STATUS.badRequest, id, code, MESSAGES.unsupportedVersion, data);
}

/** Answers one authenticated request by the revision it speaks: modern `_meta` or `initialize`. */
export function createEraDispatcher(options: EraDispatcherOptions) {
  const { handler, serverInfo, instructions } = options;
  const serializeTool = createToolSerializer();

  async function listTools(principal: McpPrincipal, requestId: string, features: ResultFeatures) {
    const tools = await handler.listTools(principal, requestId);
    return tools.map((tool) => serializeTool(tool, features));
  }

  async function callTool(
    req: AuthenticatedRequest,
    features: ResultFeatures,
    invalidStatus: number,
  ): Promise<Response> {
    const { id, message, principal, requestId, agent } = req;
    const parsed = toolCallParams.safeParse(message.params ?? {});
    if (!parsed.success) {
      return errorResponse(invalidStatus, id, JSON_RPC_ERRORS.invalidParams, MESSAGES.invalidCall);
    }
    const call: McpToolCall = parsed.data;
    const outcome = await handler.callTool(principal, requestId, call, agent);
    if (outcome.kind === MCP_CALL_OUTCOMES.unknownTool) {
      const text = `Unknown tool: ${outcome.name}`;
      return errorResponse(invalidStatus, id, JSON_RPC_ERRORS.invalidParams, text);
    }
    return resultResponse(id, callToolResult(outcome, features), features, serverInfo);
  }

  function headerMismatch(request: Request, message: ClientMessage): string | null {
    const meta = metaOf(message);
    const headers = request.headers;
    if (headers.get(MCP_HEADERS.protocolVersion) !== meta[META_KEYS.protocolVersion]) {
      return MESSAGES.versionHeader;
    }
    if (headers.get(MCP_HEADERS.method) !== message.method) return MESSAGES.methodHeader;
    if (message.method !== MCP_METHODS.toolsCall) return null;
    const named = toolCallParams.safeParse(message.params ?? {});
    const header = headers.get(MCP_HEADERS.name);
    const decoded = header === null ? null : decodeHeaderValue(header);
    const matches = named.success && decoded === named.data.name;
    return matches ? null : MESSAGES.nameHeader;
  }

  function discover(id: JsonRpcId): Response {
    const discovered = {
      supportedVersions: [...SUPPORTED_VERSIONS],
      capabilities: CAPABILITIES,
      instructions,
      ttlMs: DISCOVER_TTL_MS,
      cacheScope: CACHE_SCOPE_PRIVATE,
    };
    return resultResponse(id, discovered, MODERN_FEATURES, serverInfo);
  }

  async function modern(req: AuthenticatedRequest): Promise<Response> {
    const { id, message } = req;
    const { badRequest } = HTTP_STATUS;
    const meta = modernMeta.safeParse(metaOf(message));
    if (!meta.success) {
      return errorResponse(badRequest, id, JSON_RPC_ERRORS.invalidParams, MESSAGES.missingMeta);
    }
    const mismatch = headerMismatch(req.request, message);
    if (mismatch !== null) {
      return errorResponse(badRequest, id, JSON_RPC_ERRORS.headerMismatch, mismatch);
    }
    const version = meta.data[META_KEYS.protocolVersion];
    if (!isOneOf(MODERN_VERSIONS, version)) return unsupportedVersion(id, version);

    switch (message.method) {
      case MCP_METHODS.discover:
        return discover(id);
      case MCP_METHODS.toolsList: {
        const tools = await listTools(req.principal, req.requestId, MODERN_FEATURES);
        const listed = { tools, ttlMs: TOOL_LIST_TTL_MS, cacheScope: CACHE_SCOPE_PRIVATE };
        return resultResponse(id, listed, MODERN_FEATURES, serverInfo);
      }
      case MCP_METHODS.toolsCall:
        return callTool(req, MODERN_FEATURES, badRequest);
      default:
        return errorResponse(
          HTTP_STATUS.notFound,
          id,
          JSON_RPC_ERRORS.methodNotFound,
          MESSAGES.methodNotFound,
        );
    }
  }

  function initialize(id: JsonRpcId, message: ClientMessage): Response {
    const parsed = initializeParams.safeParse(message.params ?? {});
    const requested = parsed.success ? parsed.data.protocolVersion : null;
    const protocolVersion = isOneOf(LEGACY_VERSIONS, requested) ? requested : LATEST_LEGACY_VERSION;
    const initialized = { protocolVersion, capabilities: CAPABILITIES, serverInfo, instructions };
    return resultResponse(id, initialized, legacyFeatures(protocolVersion), serverInfo);
  }

  // 2025-11-25 transports name no status for a JSON-RPC error to a request: it travels in a 200.
  async function legacy(req: AuthenticatedRequest): Promise<Response> {
    const { id, message } = req;
    if (message.method === MCP_METHODS.initialize) return initialize(id, message);
    const header = req.request.headers.get(MCP_HEADERS.protocolVersion);
    const version = header ?? HEADERLESS_LEGACY_VERSION;
    if (!isOneOf(LEGACY_VERSIONS, version)) return unsupportedVersion(id, version);

    const features = legacyFeatures(version);
    switch (message.method) {
      case MCP_METHODS.ping:
        return resultResponse(id, {}, features, serverInfo);
      case MCP_METHODS.toolsList: {
        const tools = await listTools(req.principal, req.requestId, features);
        return resultResponse(id, { tools }, features, serverInfo);
      }
      case MCP_METHODS.toolsCall:
        return callTool(req, features, HTTP_STATUS.ok);
      default:
        return errorResponse(
          HTTP_STATUS.ok,
          id,
          JSON_RPC_ERRORS.methodNotFound,
          MESSAGES.methodNotFound,
        );
    }
  }

  // A header naming a modern revision marks a modern request even when its `_meta` is missing.
  function isModern(request: Request, message: ClientMessage): boolean {
    if (message.method === MCP_METHODS.initialize) return false;
    const header = request.headers.get(MCP_HEADERS.protocolVersion);
    return hasModernMeta(message) || isOneOf(MODERN_VERSIONS, header);
  }

  return {
    answer(req: AuthenticatedRequest): Promise<Response> {
      return isModern(req.request, req.message) ? modern(req) : legacy(req);
    },
  };
}
