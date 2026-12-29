import { AGENT_NAME_MAX_CHARS } from "@khizana/shared/host";
import { z } from "zod";
import type { ReportedClient } from "../../core/agent-identity";
import { MCP_LIMITS } from "../../core/limits";
import { BASE64_SENTINEL, JSON_RPC_VERSION, META_KEYS } from "./protocol";

const METHOD_MAX_CHARS = 128;

export const requestId = z.union([z.string(), z.number()]);
export type JsonRpcId = z.infer<typeof requestId>;

const params = z.record(z.string(), z.unknown());

/** A request (with an id) or a notification (without). Responses and batches are refused. */
export const clientMessage = z.object({
  jsonrpc: z.literal(JSON_RPC_VERSION),
  id: requestId.optional(),
  method: z.string().min(1).max(METHOD_MAX_CHARS),
  params: params.optional(),
});
export type ClientMessage = z.infer<typeof clientMessage>;

const withMeta = z.object({ _meta: params.optional() });

export const modernMeta = z.object({
  [META_KEYS.protocolVersion]: z.string().min(1),
  [META_KEYS.clientCapabilities]: params,
});

export const toolCallParams = z.object({
  name: z.string().min(1).max(MCP_LIMITS.toolNameChars),
  arguments: params.default({}),
});

export const initializeParams = z.object({ protocolVersion: z.string() });

export function metaOf(message: ClientMessage): Readonly<Record<string, unknown>> {
  const parsed = withMeta.safeParse(message.params ?? {});
  return parsed.success ? (parsed.data._meta ?? {}) : {};
}

const clientInfo = z.object({
  name: z.string().trim().min(1),
  version: z.string().optional().catch(undefined),
});
const initializeInfo = z.object({ clientInfo });
const metaInfo = z.object({ [META_KEYS.clientInfo]: clientInfo });

function reported(info: z.infer<typeof clientInfo>): ReportedClient {
  return { name: info.name.slice(0, AGENT_NAME_MAX_CHARS), version: info.version ?? null };
}

/** The agent's own `clientInfo`: from `initialize`, or from the per-request meta of the modern revision. */
export function clientInfoOf(message: ClientMessage): ReportedClient | null {
  const fromInitialize = initializeInfo.safeParse(message.params ?? {});
  if (fromInitialize.success) return reported(fromInitialize.data.clientInfo);
  const fromMeta = metaInfo.safeParse(metaOf(message));
  if (fromMeta.success) return reported(fromMeta.data[META_KEYS.clientInfo]);
  return null;
}

export function hasModernMeta(message: ClientMessage): boolean {
  return typeof metaOf(message)[META_KEYS.protocolVersion] === "string";
}

/** `=?base64?...?=` decoded, a plain value as is, and null for a sentinel that does not decode. */
export function decodeHeaderValue(value: string): string | null {
  const encoded =
    value.startsWith(BASE64_SENTINEL.prefix) && value.endsWith(BASE64_SENTINEL.suffix);
  if (!encoded) return value;
  const body = value.slice(BASE64_SENTINEL.prefix.length, -BASE64_SENTINEL.suffix.length);
  try {
    const bytes = Uint8Array.from(atob(body), (character) => character.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
