import type { OperationAccess, ResourceRef, WorkspaceRole } from "@khizana/shared/host";
import type { AppSurface } from "../../mini-apps/core/views";
import type { CallContext } from "../../shared/call-context";
import type { McpPrincipal } from "./principal";
import type { McpStructuredOutput, McpToolDescriptor } from "./server-port";

export interface McpShownApp {
  readonly app: string;
  readonly name: string;
}

/** Resolved once per request, before any tool runs. */
export interface McpToolContext {
  readonly call: CallContext;
  readonly principal: McpPrincipal;
  readonly role: WorkspaceRole;
  readonly apps: readonly McpShownApp[];
}

export interface McpToolResult {
  readonly output: McpStructuredOutput;
  /** Records the result names: returned as resource links and recorded as the call's targets. */
  readonly refs: readonly ResourceRef[];
}

export interface McpTool {
  /** `platform` or the id of the app that owns the operation. */
  readonly app: string;
  readonly access: OperationAccess;
  /** The lowest role the use case admits; the tool is listed to no one below it. */
  readonly minRole: WorkspaceRole;
  readonly descriptor: McpToolDescriptor;
  /** Validates `args` against the descriptor's input; UnprocessableError when they do not match. */
  invoke(ctx: McpToolContext, args: unknown): Promise<McpToolResult>;
}

export type AppToolFactory = (surfaces: readonly AppSurface[]) => readonly McpTool[];
