import { z } from "zod";
import { type McpHarness, modern, modernCall, type WireResult } from "./mcp-harness";

const id = z.union([z.string(), z.number()]);

export const rpcSuccess = z.object({
  jsonrpc: z.literal("2.0"),
  id,
  result: z.record(z.string(), z.unknown()),
});

export const rpcFailure = z.object({
  jsonrpc: z.literal("2.0"),
  id: id.optional(),
  error: z.object({ code: z.number(), message: z.string(), data: z.unknown().optional() }),
});

export const toolList = z.object({
  tools: z.array(
    z.object({
      name: z.string(),
      title: z.string(),
      description: z.string(),
      inputSchema: z.record(z.string(), z.unknown()),
      outputSchema: z.record(z.string(), z.unknown()).optional(),
      annotations: z.object({
        readOnlyHint: z.boolean(),
        destructiveHint: z.boolean(),
        idempotentHint: z.boolean(),
        openWorldHint: z.boolean(),
      }),
    }),
  ),
});
export type ListedTool = z.infer<typeof toolList>["tools"][number];

export const callResult = z.object({
  content: z.array(
    z.object({ type: z.string(), text: z.string().optional(), uri: z.string().optional() }),
  ),
  structuredContent: z.record(z.string(), z.unknown()).optional(),
  isError: z.boolean(),
});
export type CallResult = z.infer<typeof callResult>;

export function resultOf(wire: WireResult): Record<string, unknown> {
  return rpcSuccess.parse(wire.body).result;
}

export function errorOf(wire: WireResult) {
  return rpcFailure.parse(wire.body).error;
}

export async function listTools(h: McpHarness, key: string): Promise<readonly ListedTool[]> {
  const listed = await h.post(key, modern("tools/list"));
  return toolList.parse(resultOf(listed)).tools;
}

export async function toolNames(h: McpHarness, key: string): Promise<readonly string[]> {
  return (await listTools(h, key)).map((tool) => tool.name);
}

export async function callTool(
  h: McpHarness,
  key: string,
  name: string,
  args: object = {},
): Promise<CallResult> {
  return callResult.parse(resultOf(await h.post(key, modernCall(name, args))));
}

export function structured<S extends z.ZodType>(result: CallResult, schema: S): z.output<S> {
  return schema.parse(result.structuredContent);
}
