import { z } from "zod";
import {
  MCP_CALL_OUTCOMES,
  type McpCallOutcome,
  type McpServerInfo,
  type McpToolDescriptor,
} from "../../core/server-port";
import type { JsonRpcId } from "./messages";
import {
  CONTENT_TYPES,
  HTTP_STATUS,
  JSON_CONTENT_TYPE,
  JSON_RPC_VERSION,
  MCP_HEADERS,
  META_KEYS,
  RESULT_TYPE_COMPLETE,
} from "./protocol";

type JsonObject = Record<string, unknown>;
type JsonSchemaIo = "input" | "output";

const SCHEMA_DIALECT_KEY = "$schema";
const JSON_SCHEMA_IO = { input: "input", output: "output" } as const satisfies Record<
  JsonSchemaIo,
  JsonSchemaIo
>;

/** What a revision's results may carry: 2025-03-26 has no structured content or resource links. */
export interface ResultFeatures {
  readonly structured: boolean;
  /** Modern results carry `resultType` and the server's identity in `_meta`. */
  readonly modern: boolean;
}

export function jsonResponse(
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { [MCP_HEADERS.contentType]: JSON_CONTENT_TYPE, ...headers },
  });
}

export function emptyResponse(status: number, headers: Readonly<Record<string, string>> = {}) {
  return new Response(null, { status, headers });
}

/** An id the server could not read is left out, as the 2026-07-28 error response allows. */
export function rpcError(
  id: JsonRpcId | null,
  code: number,
  message: string,
  data?: JsonObject,
): JsonObject {
  const error = { code, message, data };
  if (id === null) return { jsonrpc: JSON_RPC_VERSION, error };
  return { jsonrpc: JSON_RPC_VERSION, id, error };
}

export function errorResponse(
  status: number,
  id: JsonRpcId | null,
  code: number,
  message: string,
  data?: JsonObject,
): Response {
  return jsonResponse(status, rpcError(id, code, message, data));
}

export function resultResponse(
  id: JsonRpcId,
  result: JsonObject,
  features: ResultFeatures,
  serverInfo: McpServerInfo,
): Response {
  const body = features.modern
    ? {
        resultType: RESULT_TYPE_COMPLETE,
        ...result,
        _meta: { [META_KEYS.serverInfo]: serverInfo },
      }
    : result;
  return jsonResponse(HTTP_STATUS.ok, { jsonrpc: JSON_RPC_VERSION, id, result: body });
}

// `$schema` is dropped: 2020-12 is the default dialect, and draft-07 validators reject the URI.
function toJsonSchema(schema: z.ZodType, io: JsonSchemaIo): JsonObject {
  const { [SCHEMA_DIALECT_KEY]: _dialect, ...rest } = z.toJSONSchema(schema, { io });
  return rest;
}

export function createToolSerializer() {
  const cache = new WeakMap<McpToolDescriptor, { input: JsonObject; output: JsonObject }>();

  function schemasOf(tool: McpToolDescriptor) {
    const cached = cache.get(tool);
    if (cached !== undefined) return cached;
    const schemas = {
      input: toJsonSchema(tool.input, JSON_SCHEMA_IO.input),
      output: toJsonSchema(tool.output, JSON_SCHEMA_IO.output),
    };
    cache.set(tool, schemas);
    return schemas;
  }

  return (tool: McpToolDescriptor, features: ResultFeatures): JsonObject => {
    const schemas = schemasOf(tool);
    return {
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: schemas.input,
      outputSchema: features.structured ? schemas.output : undefined,
      annotations: {
        title: tool.title,
        readOnlyHint: tool.annotations.readOnly,
        destructiveHint: tool.annotations.destructive,
        idempotentHint: tool.annotations.idempotent,
        openWorldHint: tool.annotations.openWorld,
      },
    };
  };
}

type ToolOutcome = Exclude<McpCallOutcome, { kind: typeof MCP_CALL_OUTCOMES.unknownTool }>;

export function callToolResult(outcome: ToolOutcome, features: ResultFeatures): JsonObject {
  switch (outcome.kind) {
    case MCP_CALL_OUTCOMES.toolError:
      return { content: [{ type: CONTENT_TYPES.text, text: outcome.message }], isError: true };
    case MCP_CALL_OUTCOMES.result: {
      const text = { type: CONTENT_TYPES.text, text: JSON.stringify(outcome.output) };
      if (!features.structured) return { content: [text], isError: false };
      const links = outcome.links.map((link) => ({ type: CONTENT_TYPES.resourceLink, ...link }));
      return { content: [text, ...links], structuredContent: outcome.output, isError: false };
    }
  }
}
