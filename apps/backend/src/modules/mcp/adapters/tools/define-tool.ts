import { UnprocessableError } from "@anbase/errors";
import {
  ACCESS_MIN_ROLE,
  type OperationAccess,
  type ResourceRef,
  type WorkspaceRole,
} from "@khizana/shared/host";
import type { z } from "zod";
import { toValidationIssues } from "../../../shared/validation-issues";
import type { McpStructuredOutput, McpToolAnnotations } from "../../core/server-port";
import type { McpTool, McpToolContext } from "../../core/tool";

const READ_ACCESS = "read" satisfies OperationAccess;

export interface ToolSpec<I extends z.ZodType, O extends z.ZodType<McpStructuredOutput>> {
  /** `{app}_{verb}_{noun}`; a contract once shipped, never renamed. */
  readonly name: string;
  readonly title: string;
  /** When to use the tool, not only what it does. */
  readonly description: string;
  readonly access: OperationAccess;
  /** Set when the use case admits another role than the access level's default. */
  readonly minRole?: WorkspaceRole;
  readonly destructive: boolean;
  readonly idempotent: boolean;
  readonly input: I;
  readonly output: O;
}

export interface ToolRunResult<O> {
  readonly output: O;
  readonly refs: readonly ResourceRef[];
}

export function annotationsFor(
  access: OperationAccess,
  destructive: boolean,
  idempotent: boolean,
): McpToolAnnotations {
  return { readOnly: access === READ_ACCESS, destructive, idempotent, openWorld: false };
}

export function parseToolInput<I extends z.ZodType>(schema: I, args: unknown): z.output<I> {
  const parsed = schema.safeParse(args);
  if (!parsed.success) throw new UnprocessableError(toValidationIssues(parsed.error));
  return parsed.data;
}

/**
 * The input is validated before `run`, and `run`'s output is parsed through the declared output
 * schema, so a result never carries a field the schema does not name.
 */
export function defineTool<I extends z.ZodType, O extends z.ZodType<McpStructuredOutput>>(
  app: string,
  spec: ToolSpec<I, O>,
  run: (ctx: McpToolContext, input: z.output<I>) => Promise<ToolRunResult<z.input<O>>>,
): McpTool {
  return {
    app,
    access: spec.access,
    minRole: spec.minRole ?? ACCESS_MIN_ROLE[spec.access],
    descriptor: {
      name: spec.name,
      title: spec.title,
      description: spec.description,
      input: spec.input,
      output: spec.output,
      annotations: annotationsFor(spec.access, spec.destructive, spec.idempotent),
    },
    async invoke(ctx, args) {
      const result = await run(ctx, parseToolInput(spec.input, args));
      return { output: spec.output.parse(result.output), refs: result.refs };
    },
  };
}
