import type { OperationSpec } from "@khizana/host-sdk";
import { ACCESS_MIN_ROLE } from "@khizana/shared/host";
import { z } from "zod";
import type { OperationUseCases } from "../../../mini-apps/core/operation-use-cases";
import type { AppSurface, SurfaceOperation } from "../../../mini-apps/core/views";
import type { McpStructuredOutput } from "../../core/server-port";
import type { AppToolFactory, McpTool } from "../../core/tool";
import { annotationsFor, parseToolInput } from "./define-tool";

// OperationSpec has no idempotence field, so no app tool claims it.
const OPERATIONS_DECLARE_IDEMPOTENCE = false;
const WRAPPED_OUTPUT_KEY = "result";

interface StructuredOutput {
  readonly schema: z.ZodType<McpStructuredOutput>;
  wrap(output: unknown): McpStructuredOutput;
}

function isRecord(value: unknown): value is McpStructuredOutput {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Structured content is an object in every served revision, so a non-object output is wrapped.
function structuredOutput(spec: OperationSpec): StructuredOutput {
  const { output } = spec;
  if (output instanceof z.ZodObject) {
    return {
      schema: output,
      wrap: (value) => (isRecord(value) ? value : { [WRAPPED_OUTPUT_KEY]: value }),
    };
  }
  return {
    schema: z.object({ [WRAPPED_OUTPUT_KEY]: output }),
    wrap: (value) => ({ [WRAPPED_OUTPUT_KEY]: value }),
  };
}

function appTool(
  app: string,
  operation: SurfaceOperation,
  operations: Pick<OperationUseCases, "invokeOperation">,
): McpTool {
  const { spec, toolName } = operation;
  const output = structuredOutput(spec);
  return {
    app,
    access: spec.access,
    minRole: ACCESS_MIN_ROLE[spec.access],
    descriptor: {
      name: toolName,
      title: spec.title,
      description: spec.description,
      input: spec.input,
      output: output.schema,
      annotations: annotationsFor(spec.access, spec.destructive, OPERATIONS_DECLARE_IDEMPOTENCE),
    },
    async invoke(ctx, args) {
      const input = parseToolInput(spec.input, args);
      const result = await operations.invokeOperation(ctx.call, {
        app,
        operationId: spec.id,
        input,
      });
      return { output: output.wrap(result.output), refs: result.refs };
    },
  };
}

/** One tool per operation the caller's surfaces list; the operation use case authorizes each call. */
export function createAppToolFactory(
  operations: Pick<OperationUseCases, "invokeOperation">,
): AppToolFactory {
  return (surfaces: readonly AppSurface[]) =>
    surfaces.flatMap((surface) =>
      surface.operations.map((operation) => appTool(surface.app, operation, operations)),
    );
}
