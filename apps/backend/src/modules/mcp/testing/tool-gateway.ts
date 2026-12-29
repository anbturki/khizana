import { createLogger } from "@anbase/logger";
import { OPERATION_ACCESS, type OperationAccess, type WorkspaceRole } from "@khizana/shared/host";
import { z } from "zod";
import { createMemoryAuditLog, type MemoryAuditLog } from "../../audit/testing/memory-audit";
import { MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import { createToolSerializer } from "../adapters/json-rpc/wire";
import { createMcpGateway } from "../core/gateway";
import type { McpPrincipal } from "../core/principal";
import {
  MCP_CALL_OUTCOMES,
  type McpCallOutcome,
  type McpStructuredOutput,
} from "../core/server-port";
import type { McpTool } from "../core/tool";

const logger = createLogger({ name: "tool-gateway-test", level: "silent" });
const FEATURES = { structured: true, modern: true } as const;

const objectSchema = z.looseObject({ type: z.literal("object") });

// Parsing asserts what every client needs: an object at the root of both schemas.
const listedTool = z.object({
  name: z.string(),
  inputSchema: objectSchema,
  outputSchema: objectSchema,
  annotations: z.object({
    readOnlyHint: z.boolean(),
    destructiveHint: z.boolean(),
    idempotentHint: z.boolean(),
  }),
});
export type ListedTool = z.infer<typeof listedTool>;

export const TOOL_TEST_WORKSPACE = "ws-a";
export const TOOL_TEST_USER = "user-1";
export const TOOL_TEST_CONNECTION = "conn-1";

export interface ToolGateway {
  readonly audit: MemoryAuditLog;
  listed(): Promise<readonly ListedTool[]>;
  call(name: string, args: Readonly<Record<string, unknown>>): Promise<McpCallOutcome>;
}

export interface ToolGatewayOptions {
  readonly role: WorkspaceRole;
  readonly scopes?: readonly OperationAccess[];
}

/** The real gateway over tools built on use-case doubles: filtering, masking and the audit row. */
export function toolGateway(tools: readonly McpTool[], options: ToolGatewayOptions): ToolGateway {
  const audit = createMemoryAuditLog();
  const gateway = createMcpGateway({
    operations: { resolveCallerSurfaces: async () => ({ role: options.role, surfaces: [] }) },
    platformTools: tools,
    appTools: () => [],
    audit: audit.sink,
    clock: () => new Date("2026-09-28T00:00:00Z"),
    logger,
  });
  const principal: McpPrincipal = {
    connectionId: TOOL_TEST_CONNECTION,
    connectionName: "Test client",
    workspaceId: TOOL_TEST_WORKSPACE,
    userId: TOOL_TEST_USER,
    scopes: new Set(options.scopes ?? OPERATION_ACCESS),
    miniAppScope: MINI_APP_SCOPE_ALL,
    rateKey: TOOL_TEST_CONNECTION,
  };
  const serialize = createToolSerializer();
  return {
    audit,
    async listed() {
      const descriptors = await gateway.listTools(principal, "req-list");
      return descriptors.map((descriptor) => listedTool.parse(serialize(descriptor, FEATURES)));
    },
    call: (name, args) => gateway.callTool(principal, "req-call", { name, arguments: args }),
  };
}

export function outputOf(outcome: McpCallOutcome): McpStructuredOutput {
  if (outcome.kind !== MCP_CALL_OUTCOMES.result)
    throw new Error(`Expected a result, got ${outcome.kind}.`);
  return outcome.output;
}

export function errorMessageOf(outcome: McpCallOutcome): string {
  if (outcome.kind !== MCP_CALL_OUTCOMES.toolError)
    throw new Error(`Expected a tool error, got ${outcome.kind}.`);
  return outcome.message;
}
