import type { Logger } from "@anbase/logger";
import { z } from "zod";
import { provisioningFailed, provisioningRateLimited } from "../application/email-errors";

export type CloudflareFetch = (url: string, init: RequestInit) => Promise<Response>;

const API_ORIGIN = "https://api.cloudflare.com/client/v4";
const TIMEOUT_MS = 10_000;
const TOO_MANY_REQUESTS = 429;
const MS_PER_SECOND = 1_000;
const JSON_CONTENT_TYPE = "application/json";

export const CLOUDFLARE_METHODS = {
  get: "GET",
  post: "POST",
  delete: "DELETE",
} as const;
export type CloudflareMethod = (typeof CLOUDFLARE_METHODS)[keyof typeof CLOUDFLARE_METHODS];

const envelope = z.object({
  success: z.boolean(),
  errors: z.array(z.object({ code: z.number(), message: z.string() })).default([]),
  result: z.unknown(),
  result_info: z
    .object({ page: z.number().int(), total_pages: z.number().int().optional() })
    .optional(),
});

export interface CloudflareRequest<T> {
  readonly method: CloudflareMethod;
  readonly path: string;
  readonly result: z.ZodType<T>;
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

export interface CloudflarePage<T> {
  readonly result: T;
  readonly page: number;
  readonly totalPages: number;
}

export interface CloudflareApi {
  call<T>(request: CloudflareRequest<T>): Promise<T>;
  page<T>(request: CloudflareRequest<T>): Promise<CloudflarePage<T>>;
}

export interface CloudflareApiOptions {
  readonly apiToken: string;
  readonly fetch: CloudflareFetch;
  readonly logger: Logger;
}

function retryAfterMs(response: Response): number | undefined {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * MS_PER_SECOND : undefined;
}

/** The v4 API envelope, parsed; logs the path, status and error codes, never the token or a body. */
export function createCloudflareApi(options: CloudflareApiOptions): CloudflareApi {
  const { logger } = options;

  async function send<T>(request: CloudflareRequest<T>): Promise<CloudflarePage<T>> {
    const url = new URL(`${API_ORIGIN}${request.path}`);
    for (const [key, value] of Object.entries(request.query ?? {})) {
      url.searchParams.set(key, value);
    }
    const headers = new Headers({ authorization: `Bearer ${options.apiToken}` });
    if (request.body !== undefined) headers.set("content-type", JSON_CONTENT_TYPE);
    const response = await options
      .fetch(url.toString(), {
        method: request.method,
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      .catch((error: unknown) => {
        logger.warn({ err: error, path: request.path }, "cloudflare request did not complete");
        throw provisioningFailed();
      });
    if (response.status === TOO_MANY_REQUESTS)
      throw provisioningRateLimited(retryAfterMs(response));
    const parsed = envelope.safeParse(await response.json().catch(() => null));
    const failed = !response.ok || !parsed.success || !parsed.data.success;
    if (failed) {
      const codes = parsed.success ? parsed.data.errors.map((error) => error.code) : [];
      logger.warn(
        { path: request.path, method: request.method, status: response.status, codes },
        "cloudflare request failed",
      );
      throw provisioningFailed();
    }
    const result = request.result.safeParse(parsed.data.result);
    if (!result.success) {
      logger.warn({ path: request.path, method: request.method }, "cloudflare result unexpected");
      throw provisioningFailed();
    }
    const page = parsed.data.result_info?.page ?? 1;
    return { result: result.data, page, totalPages: parsed.data.result_info?.total_pages ?? page };
  }

  return {
    async call(request) {
      return (await send(request)).result;
    },
    page: send,
  };
}
