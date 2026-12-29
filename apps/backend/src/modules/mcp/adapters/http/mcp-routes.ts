import { requestIdPlugin } from "@anbase/elysia";
import { Elysia } from "elysia";
import type { McpServer } from "../../core/server-port";
import { HTTP_STATUS, MCP_ALLOWED_METHODS, MCP_HEADERS } from "../json-rpc/protocol";

/** Published as is, on the web origin too: never under the internal /api mount. */
export const MCP_PATH = "/mcp";

// 2026-07-28 streamable-http, backward compatibility: GET (the old SSE stream) and DELETE (the old
// session end) are 405 on a server without sessions.
function methodNotAllowed(): Response {
  return new Response(null, {
    status: HTTP_STATUS.methodNotAllowed,
    headers: { [MCP_HEADERS.allow]: MCP_ALLOWED_METHODS },
  });
}

export function mcpRoutes(server: McpServer) {
  return new Elysia({ name: "mcpRoutes" })
    .use(requestIdPlugin)
    .post(MCP_PATH, ({ request, requestId }) => server.handle(request, requestId), {
      parse: "none",
    })
    .get(MCP_PATH, methodNotAllowed)
    .delete(MCP_PATH, methodNotAllowed);
}
