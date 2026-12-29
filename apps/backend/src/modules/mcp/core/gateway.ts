import { AppError, NotFoundError, UnauthenticatedError, UnprocessableError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import {
  type AgentIdentity,
  type AuditResult,
  formatRef,
  OPERATION_ACCESS,
  PLATFORM_APP,
  type ResourceRef,
} from "@khizana/shared/host";
import { MCP_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { AUDIT_RESULT } from "../../audit/core/run-audited";
import type { OperationUseCases } from "../../mini-apps/core/operation-use-cases";
import { meetsRole } from "../../workspaces/core/membership-port";
import type { McpActivityNotifier } from "./activity-notifier";
import { MCP_LIMITS } from "./limits";
import { type McpPrincipal, mcpCallContext } from "./principal";
import {
  MCP_CALL_OUTCOMES,
  type McpCallOutcome,
  type McpRequestHandler,
  type McpResourceLink,
} from "./server-port";
import type { AppToolFactory, McpTool, McpToolContext } from "./tool";

export const MCP_TOOL_TARGET_KIND = "mcp_tool";
export const MCP_FAILURE_REASONS = {
  unknownTool: "mcp.unknown_tool",
  internal: "internal",
} as const;
export const MASKED_TOOL_ERROR = "The operation could not be completed.";

const [, WRITE_ACCESS] = OPERATION_ACCESS;
const CLIENT_ERROR_STATUS_BELOW = 500;
const WHOLE_INPUT = "input";

export interface McpGatewayDeps {
  readonly operations: Pick<OperationUseCases, "resolveCallerSurfaces">;
  readonly platformTools: readonly McpTool[];
  readonly appTools: AppToolFactory;
  readonly audit: AuditPort;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly activity?: McpActivityNotifier;
}

interface Toolbox {
  readonly context: McpToolContext;
  readonly tools: readonly McpTool[];
}

interface CallRecord {
  readonly app: string;
  readonly tool: string;
  readonly result: AuditResult;
  readonly reason: string | null;
  readonly refs: readonly ResourceRef[];
}

interface ToolFailure {
  readonly message: string;
  readonly reason: string;
}

function byName(a: McpTool, b: McpTool): number {
  return a.descriptor.name.localeCompare(b.descriptor.name);
}

function isClientSafe(error: unknown): error is AppError {
  return error instanceof AppError && error.status < CLIENT_ERROR_STATUS_BELOW;
}

function clientMessage(error: AppError): string {
  if (!(error instanceof UnprocessableError)) return error.message;
  const issues = error.issues.map((issue) => {
    const path = issue.path === "" ? WHOLE_INPUT : issue.path;
    return `${path}: ${issue.message}`;
  });
  return [error.message, ...issues].join(" ");
}

function resourceLink(ref: ResourceRef): McpResourceLink {
  return { uri: formatRef(ref), name: `${ref.app}/${ref.kind}/${ref.id}` };
}

/** The MCP use case: which tools a principal sees, and one audited call. */
export function createMcpGateway(deps: McpGatewayDeps): McpRequestHandler {
  const { audit, clock, logger } = deps;

  // A member removed from the workspace reads as an unknown credential, not as a missing record.
  async function toolbox(
    principal: McpPrincipal,
    requestId: string,
    agent?: AgentIdentity,
  ): Promise<Toolbox> {
    const call = mcpCallContext(principal, requestId, agent);
    const resolved = await deps.operations.resolveCallerSurfaces(call).catch((error: unknown) => {
      if (error instanceof NotFoundError) throw new UnauthenticatedError();
      throw error;
    });
    const permitted = (tool: McpTool) =>
      principal.scopes.has(tool.access) && meetsRole(resolved.role, tool.minRole);
    const appTools = [...deps.appTools(resolved.surfaces)].sort(byName);
    const tools = [...deps.platformTools, ...appTools].filter(permitted);
    const apps = resolved.surfaces.map((surface) => ({ app: surface.app, name: surface.name }));
    return { context: { call, principal, role: resolved.role, apps }, tools };
  }

  async function record(context: McpToolContext, entry: CallRecord): Promise<void> {
    const targets = entry.refs.slice(0, MCP_LIMITS.auditTargetsPerCall).map(formatRef);
    await audit.append({
      workspaceId: context.call.workspaceId,
      actor: context.call.actor,
      action: MCP_AUDIT_ACTIONS.toolCalled,
      app: entry.app,
      target: { kind: MCP_TOOL_TARGET_KIND, id: entry.tool },
      result: entry.result,
      reason: entry.reason,
      source: context.call.source,
      requestId: context.call.requestId,
      occurredAt: clock(),
      summary: { connectionId: context.principal.connectionId, targets },
    });
  }

  function failureOf(error: unknown, context: McpToolContext, tool: string): ToolFailure {
    if (isClientSafe(error)) return { message: clientMessage(error), reason: error.code };
    logger.error({ err: error, requestId: context.call.requestId, tool }, "mcp tool failed");
    return { message: MASKED_TOOL_ERROR, reason: MCP_FAILURE_REASONS.internal };
  }

  async function runTool(context: McpToolContext, tool: McpTool, args: unknown) {
    const name = tool.descriptor.name;
    try {
      const result = await tool.invoke(context, args);
      await record(context, {
        app: tool.app,
        tool: name,
        result: AUDIT_RESULT.success,
        reason: null,
        refs: result.refs,
      });
      if (tool.app !== PLATFORM_APP && tool.access === WRITE_ACCESS) {
        await deps.activity?.wrote(context, tool);
      }
      const links = result.refs.slice(0, MCP_LIMITS.resourceLinksPerResult).map(resourceLink);
      return { kind: MCP_CALL_OUTCOMES.result, output: result.output, links } as const;
    } catch (error) {
      const failure = failureOf(error, context, name);
      await record(context, {
        app: tool.app,
        tool: name,
        result: AUDIT_RESULT.failure,
        reason: failure.reason,
        refs: [],
      });
      return { kind: MCP_CALL_OUTCOMES.toolError, message: failure.message } as const;
    }
  }

  return {
    async listTools(principal, requestId) {
      const { tools } = await toolbox(principal, requestId);
      return tools.map((tool) => tool.descriptor);
    },

    async callTool(principal, requestId, call, agent): Promise<McpCallOutcome> {
      const { context, tools } = await toolbox(principal, requestId, agent);
      const tool = tools.find((candidate) => candidate.descriptor.name === call.name);
      if (tool !== undefined) return runTool(context, tool, call.arguments);
      await record(context, {
        app: PLATFORM_APP,
        tool: call.name,
        result: AUDIT_RESULT.failure,
        reason: MCP_FAILURE_REASONS.unknownTool,
        refs: [],
      });
      return { kind: MCP_CALL_OUTCOMES.unknownTool, name: call.name };
    },
  };
}
