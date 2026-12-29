import { UnauthenticatedError } from "@anbase/errors";
import type { AgentIdentity } from "@khizana/shared/host";
import type { ReportedClient } from "../../core/agent-identity";
import { MCP_LIMITS } from "../../core/limits";
import type { McpServer, McpServerOptions } from "../../core/server-port";
import { createEraDispatcher } from "./dispatch";
import { clientInfoOf, clientMessage } from "./messages";
import { BEARER_CHALLENGE, HTTP_STATUS, JSON_RPC_ERRORS, MCP_HEADERS } from "./protocol";
import { readJsonBody } from "./read-body";
import { emptyResponse, errorResponse, jsonResponse, rpcError } from "./wire";

const MS_PER_SECOND = 1000;
const REPORTED_LOG_MAX_CHARS = 256;

const MESSAGES = {
  forbiddenOrigin: "This origin may not call the MCP endpoint.",
  unauthenticated: "Missing or invalid credentials.",
  rateLimited: "Too many requests.",
  invalidRequest: "The body must be one JSON-RPC request or notification.",
  internal: "The request could not be completed.",
} as const;

function unauthorized(): Response {
  const body = rpcError(null, JSON_RPC_ERRORS.unauthenticated, MESSAGES.unauthenticated);
  return jsonResponse(HTTP_STATUS.unauthorized, body, {
    [MCP_HEADERS.authenticate]: BEARER_CHALLENGE,
  });
}

function rateLimited(retryAfterMs: number): Response {
  const body = rpcError(null, JSON_RPC_ERRORS.rateLimited, MESSAGES.rateLimited);
  const seconds = Math.ceil(retryAfterMs / MS_PER_SECOND);
  return jsonResponse(HTTP_STATUS.tooManyRequests, body, {
    [MCP_HEADERS.retryAfter]: String(seconds),
  });
}

/**
 * The project-local MCP server: stateless JSON-RPC over Streamable HTTP, JSON responses only (no
 * SSE), for both the modern revision and the `initialize` revisions.
 */
export function createLocalMcpServer(options: McpServerOptions): McpServer {
  const { authenticator, rateLimiter, logger } = options;
  const allowedOrigins = new Set(options.allowedOrigins.map((origin) => new URL(origin).origin));
  const dispatcher = createEraDispatcher(options);

  function originAllowed(request: Request): boolean {
    const origin = request.headers.get(MCP_HEADERS.origin);
    return origin === null || allowedOrigins.has(origin);
  }

  // Logged so the matcher rules can be checked against what real clients send.
  function identify(
    request: Request,
    requestId: string,
    clientInfo: ReportedClient | null,
  ): AgentIdentity | undefined {
    const header = request.headers.get(MCP_HEADERS.userAgent);
    const userAgent = header === null ? null : header.slice(0, REPORTED_LOG_MAX_CHARS);
    const agent = options.agentIdentity.resolve({ clientInfo, userAgent });
    if (agent === undefined) return undefined;
    const reported = {
      requestId,
      agentKind: agent.kind,
      clientName: clientInfo?.name,
      clientVersion: clientInfo?.version?.slice(0, REPORTED_LOG_MAX_CHARS),
      userAgent,
    };
    logger.info(reported, "mcp agent reported");
    return agent;
  }

  // Credentials first: a stranger learns nothing about the body, the version or the methods.
  async function answer(request: Request, requestId: string): Promise<Response> {
    if (!originAllowed(request)) {
      const code = JSON_RPC_ERRORS.forbiddenOrigin;
      return errorResponse(HTTP_STATUS.forbidden, null, code, MESSAGES.forbiddenOrigin);
    }
    const principal = await authenticator.authenticate(request);
    if (principal === null) return unauthorized();
    const admitted = await rateLimiter.admit(principal.rateKey);
    if (!admitted.allowed) return rateLimited(admitted.retryAfterMs);

    const body = await readJsonBody(request, MCP_LIMITS.requestBodyBytes);
    if (!body.ok) return errorResponse(body.status, null, body.code, body.message);
    const parsed = clientMessage.safeParse(body.value);
    if (!parsed.success) {
      const code = JSON_RPC_ERRORS.invalidRequest;
      return errorResponse(HTTP_STATUS.badRequest, null, code, MESSAGES.invalidRequest);
    }
    const message = parsed.data;
    const clientInfo = clientInfoOf(message);
    if (message.id === undefined) return emptyResponse(HTTP_STATUS.accepted);
    const agent = identify(request, requestId, clientInfo);
    return dispatcher.answer({ request, id: message.id, message, principal, requestId, agent });
  }

  return {
    async handle(request, requestId) {
      try {
        return await answer(request, requestId);
      } catch (error) {
        if (error instanceof UnauthenticatedError) return unauthorized();
        logger.error({ err: error, requestId }, "mcp request failed");
        const code = JSON_RPC_ERRORS.internalError;
        return errorResponse(HTTP_STATUS.internalError, null, code, MESSAGES.internal);
      }
    },
  };
}
