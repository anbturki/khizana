import type { Logger } from "@anbase/logger";
import type { RateLimiterPort } from "@anbase/rate-limit";
import type { AgentIdentity } from "@khizana/shared/host";
import type { z } from "zod";
import type { AgentIdentityResolver } from "./agent-identity";
import type { McpAuthenticator } from "./ports";
import type { McpPrincipal } from "./principal";

/** `local` is this project's own JSON-RPC adapter. */
export const MCP_SERVER_KINDS = ["local"] as const;
export type McpServerKind = (typeof MCP_SERVER_KINDS)[number];

export interface McpToolAnnotations {
  readonly readOnly: boolean;
  readonly destructive: boolean;
  readonly idempotent: boolean;
  readonly openWorld: boolean;
}

export type McpStructuredOutput = Readonly<Record<string, unknown>>;

export interface McpToolDescriptor {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly input: z.ZodType;
  /** Always an object schema: structured content is an object in every protocol revision served. */
  readonly output: z.ZodType<McpStructuredOutput>;
  readonly annotations: McpToolAnnotations;
}

export interface McpResourceLink {
  readonly uri: string;
  readonly name: string;
}

export const MCP_CALL_OUTCOMES = {
  result: "result",
  toolError: "tool_error",
  unknownTool: "unknown_tool",
} as const;

export type McpCallOutcome =
  | {
      readonly kind: typeof MCP_CALL_OUTCOMES.result;
      readonly output: McpStructuredOutput;
      readonly links: readonly McpResourceLink[];
    }
  | { readonly kind: typeof MCP_CALL_OUTCOMES.toolError; readonly message: string }
  | { readonly kind: typeof MCP_CALL_OUTCOMES.unknownTool; readonly name: string };

export interface McpToolCall {
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
}

/** Protocol-free: the tools a principal sees and what calling one does. */
export interface McpRequestHandler {
  /** UnauthenticatedError when the principal no longer belongs to its workspace. */
  listTools(principal: McpPrincipal, requestId: string): Promise<readonly McpToolDescriptor[]>;
  callTool(
    principal: McpPrincipal,
    requestId: string,
    call: McpToolCall,
    agent?: AgentIdentity,
  ): Promise<McpCallOutcome>;
}

export interface McpServerInfo {
  readonly name: string;
  readonly version: string;
}

export interface McpServerOptions {
  readonly serverInfo: McpServerInfo;
  readonly instructions: string;
  /** An `Origin` outside this list is refused with 403; a request without one passes. */
  readonly allowedOrigins: readonly string[];
  readonly authenticator: McpAuthenticator;
  readonly rateLimiter: RateLimiterPort;
  readonly agentIdentity: AgentIdentityResolver;
  readonly handler: McpRequestHandler;
  readonly logger: Logger;
}

export interface McpServer {
  handle(request: Request, requestId: string): Promise<Response>;
}
