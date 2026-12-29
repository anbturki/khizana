import { errorPlugin, requestIdPlugin } from "@anbase/elysia";
import { createLogger } from "@anbase/logger";
import type { HostLimits } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { createHost, HOST_VERSION } from "../../../host/create-host";
import {
  type AppFactory,
  type HostHarness,
  TEST_USER_HEADER,
  testHostEnv,
  withHost,
  workspacePath,
} from "../../../host/testing/host-harness";
import { createStaticCatalog } from "../../mini-apps/adapters/static-catalog";
import { userActor } from "../../shared/testing/call-context";
import { createUnwiredDirectory } from "../../workspaces/testing/unwired-directory";
import { MCP_HEADERS, META_KEYS, MODERN_VERSIONS } from "../adapters/json-rpc/protocol";
import { createPostgresRateLimiter } from "../adapters/postgres-rate-limiter";
import { MCP_LIMITS } from "../core/limits";
import { createHarnessKeys } from "./harness-keys";

export const ALLOWED_ORIGIN = "http://localhost:3960";
export const [MODERN_VERSION] = MODERN_VERSIONS;
export const MCP_ENDPOINT = "/mcp";

const logger = createLogger({ name: "mcp-test", level: "silent" });
const JSON_TYPE = "application/json";
const GENEROUS_LIMIT = { limit: 10_000, windowMs: 60_000 } as const;
const CLIENT_INFO: ClientInfo = { name: "khizana-test", version: "0.0.0" };

export interface RateLimitOptions {
  readonly limit: number;
  readonly windowMs: number;
}

export interface McpHarnessOptions {
  readonly apps: readonly AppFactory[];
  readonly limits?: Partial<HostLimits>;
  readonly rateLimit?: RateLimitOptions;
  /** Writes audit rows to the audit table instead of the in-memory log, for the activity feed. */
  readonly realAudit?: boolean;
}

export interface ClientInfo {
  readonly name: string;
  readonly version?: string;
}

export interface WireResult {
  readonly status: number;
  readonly body: unknown;
  readonly headers: Headers;
}

export interface WireRequest {
  readonly body: unknown;
  readonly headers: Readonly<Record<string, string>>;
}

export interface CreatedConnectionBody {
  readonly id: string;
  readonly key: string;
}

export interface McpHarness extends HostHarness {
  /** Moves the host's clock, and so the keys' expiry and the rate window. */
  advance(ms: number): void;
  /** The app with the MCP endpoint and connection routes. */
  callMcpHost(
    method: string,
    path: string,
    options?: { as?: string; body?: unknown },
  ): Promise<WireResult>;
  connect(workspaceId: string, userId: string, body?: object): Promise<CreatedConnectionBody>;
  post(
    key: string | null,
    request: WireRequest,
    extra?: Record<string, string>,
  ): Promise<WireResult>;
  /** A raw request to the MCP endpoint with the key, for bodies `post` cannot send. */
  send(key: string, init: RequestInit): Promise<Response>;
  /** A valid, enabled, scoped key with no connection row, as a browser-made key is. */
  issueUnboundKey(userId: string): Promise<string>;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  return text === "" ? null : JSON.parse(text);
}

async function toWire(response: Response): Promise<WireResult> {
  return { status: response.status, headers: response.headers, body: await readBody(response) };
}

// Workspaces are organizations; a connection row points at one.
let nextId = 1;

export function modern(
  method: string,
  params: object = {},
  name?: string,
  version: string = MODERN_VERSION,
  clientInfo: ClientInfo = CLIENT_INFO,
): WireRequest {
  const meta = {
    [META_KEYS.protocolVersion]: version,
    [META_KEYS.clientCapabilities]: {},
    [META_KEYS.clientInfo]: clientInfo,
  };
  const headers: Record<string, string> = {
    [MCP_HEADERS.protocolVersion]: version,
    [MCP_HEADERS.method]: method,
  };
  if (name !== undefined) headers[MCP_HEADERS.name] = name;
  const body = { jsonrpc: "2.0", id: nextId++, method, params: { ...params, _meta: meta } };
  return { body, headers };
}

export function modernCall(
  name: string,
  args: object = {},
  clientInfo: ClientInfo = CLIENT_INFO,
): WireRequest {
  return modern("tools/call", { name, arguments: args }, name, MODERN_VERSION, clientInfo);
}

/** Without a version, the request has no MCP-Protocol-Version header (as `initialize` sends). */
export function legacy(method: string, params: object = {}, version?: string): WireRequest {
  const headers: Record<string, string> = {};
  if (version !== undefined) headers[MCP_HEADERS.protocolVersion] = version;
  return { body: { jsonrpc: "2.0", id: nextId++, method, params }, headers };
}

const createdConnection = z.object({
  connection: z.object({ id: z.string() }),
  key: z.string(),
});

export async function withMcp(
  options: McpHarnessOptions,
  work: (harness: McpHarness) => Promise<void>,
): Promise<void> {
  await withHost({ apps: options.apps, limits: options.limits }, async (h) => {
    let offsetMs = 0;
    const clock = () => new Date(Date.now() + offsetMs);
    const keys = createHarnessKeys(h.db, clock);
    const rateLimit = options.rateLimit ?? GENEROUS_LIMIT;
    const host = createHost({
      db: h.db,
      logger,
      env: testHostEnv(),
      objectStore: h.objects,
      email: h.email.port,
      resolveActor: async (request) => {
        const userId = request.headers.get(TEST_USER_HEADER);
        return userId === null ? null : userActor(userId);
      },
      limits: options.limits,
      clock,
      overrides: {
        membership: h.membership,
        audit: options.realAudit ? undefined : h.audit.sink,
        catalog: createStaticCatalog(options.apps, { logger, clock }, HOST_VERSION),
        directory: createUnwiredDirectory(),
      },
      mcp: {
        verifier: keys.verifier,
        keys: keys.issuer,
        allowedOrigins: [ALLOWED_ORIGIN],
        rateLimiter: createPostgresRateLimiter(h.db, { ...rateLimit, now: clock }),
      },
    });
    const app = new Elysia().use(requestIdPlugin).use(errorPlugin(logger)).use(host.routes);

    async function callMcpHost(
      method: string,
      path: string,
      { as, body }: { as?: string; body?: unknown } = {},
    ) {
      const headers = new Headers();
      if (as !== undefined) headers.set(TEST_USER_HEADER, as);
      if (body !== undefined) headers.set(MCP_HEADERS.contentType, JSON_TYPE);
      const payload = body === undefined ? undefined : JSON.stringify(body);
      const request = new Request(`http://localhost${path}`, { method, headers, body: payload });
      return toWire(await app.handle(request));
    }

    const harness: McpHarness = {
      ...h,
      advance(ms) {
        offsetMs += ms;
      },
      callMcpHost,
      async connect(workspaceId, userId, body = {}) {
        const created = await callMcpHost("POST", workspacePath(workspaceId, "/mcp-connections"), {
          as: userId,
          body: { name: "test agent", scopes: ["read", "write"], ...body },
        });
        const parsed = createdConnection.parse(created.body);
        return { id: parsed.connection.id, key: parsed.key };
      },
      async post(key, request, extra = {}) {
        const headers = new Headers({ [MCP_HEADERS.contentType]: JSON_TYPE, ...request.headers });
        if (key !== null) headers.set("authorization", `Bearer ${key}`);
        for (const [name, value] of Object.entries(extra)) headers.set(name, value);
        const init = { method: "POST", headers, body: JSON.stringify(request.body) };
        return toWire(await app.handle(new Request(`http://localhost${MCP_ENDPOINT}`, init)));
      },
      async issueUnboundKey(userId) {
        const issued = await keys.issuer.issue({
          userId,
          name: "unbound",
          scopes: ["read", "write"],
          expiresInSeconds: MCP_LIMITS.keyLifetimeSeconds,
        });
        return issued.key;
      },
      send(key, init) {
        const headers = new Headers(init.headers);
        headers.set("authorization", `Bearer ${key}`);
        return app.handle(new Request(`http://localhost${MCP_ENDPOINT}`, { ...init, headers }));
      },
    };
    await work(harness);
  });
}
