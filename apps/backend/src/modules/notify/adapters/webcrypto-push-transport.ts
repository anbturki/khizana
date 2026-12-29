import type { Logger } from "@anbase/logger";
import {
  buildPushPayload,
  type PushMessage,
  type PushSubscription,
} from "@block65/webcrypto-web-push";
import {
  PUSH_ANSWERS,
  type PushAnswer,
  type PushTarget,
  type PushTransport,
  type VapidConfig,
} from "../core/push-transport";
import type { HttpFetch } from "./telegram-bot-api";

const REQUEST_TIMEOUT_MS = 10_000;
const MS_PER_SECOND = 1_000;
const RETRY_AFTER_HEADER = "retry-after";
const DELAY_SECONDS = /^\d+$/;
const HTTP_STATUS = {
  redirect: 300,
  clientError: 400,
  notFound: 404,
  gone: 410,
  tooManyRequests: 429,
  serverError: 500,
} as const;
// A redirect is never followed: it could point the host at any server.
const NO_REDIRECTS = "manual" satisfies RequestRedirect;
// RFC 8030 section 7.3: the push service answers 404 or 410 once a subscription has expired.
const GONE_STATUSES: ReadonlySet<number> = new Set([HTTP_STATUS.notFound, HTTP_STATUS.gone]);

const DELIVERED: PushAnswer = { kind: PUSH_ANSWERS.delivered };
const GONE: PushAnswer = { kind: PUSH_ANSWERS.gone };
const REFUSED: PushAnswer = { kind: PUSH_ANSWERS.refused };
const UNAVAILABLE: PushAnswer = { kind: PUSH_ANSWERS.unavailable };

export interface WebcryptoPushTransportOptions {
  readonly vapid: VapidConfig;
  readonly fetch: HttpFetch;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** RFC 9110 section 10.2.3: delay-seconds or an HTTP-date. */
function retryAfterMs(response: Response, now: Date): number | undefined {
  const value = response.headers.get(RETRY_AFTER_HEADER)?.trim();
  if (value === undefined) return undefined;
  if (DELAY_SECONDS.test(value)) return Number(value) * MS_PER_SECOND;
  const at = Date.parse(value);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, at - now.getTime());
}

function answerOf(response: Response, now: Date): PushAnswer {
  const status = response.status;
  if (response.ok) return DELIVERED;
  if (status >= HTTP_STATUS.redirect && status < HTTP_STATUS.clientError) return REFUSED;
  if (GONE_STATUSES.has(status)) return GONE;
  if (status === HTTP_STATUS.tooManyRequests) {
    return { kind: PUSH_ANSWERS.throttled, retryAfterMs: retryAfterMs(response, now) };
  }
  if (status >= HTTP_STATUS.serverError) return UNAVAILABLE;
  return REFUSED;
}

function errorKind(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

function toSubscription(target: PushTarget): PushSubscription {
  return {
    endpoint: target.endpoint,
    expirationTime: target.expirationTime?.getTime() ?? null,
    keys: { p256dh: target.p256dh, auth: target.auth },
  };
}

/** RFC 8291 aes128gcm with RFC 8292 VAPID, on Web Crypto alone so it runs in a Worker. */
export function createWebcryptoPushTransport(
  options: WebcryptoPushTransportOptions,
): PushTransport {
  const { vapid, fetch, clock, logger } = options;

  return {
    async send(target, request) {
      const message: PushMessage = {
        data: request.payload,
        options: { ttl: request.ttlSeconds, urgency: request.urgency, topic: request.topic },
      };
      // Endpoints and keys stay out of the log: an endpoint is a capability to push to a device.
      const built = await buildPushPayload(message, toSubscription(target), vapid).catch(
        (error: unknown) => {
          logger.warn({ kind: errorKind(error) }, "push message could not be built");
          return null;
        },
      );
      if (built === null) return REFUSED;
      try {
        const response = await fetch(target.endpoint, {
          method: built.method,
          headers: built.headers,
          body: built.body,
          redirect: NO_REDIRECTS,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        return answerOf(response, clock());
      } catch (error) {
        logger.warn({ kind: errorKind(error) }, "push request did not complete");
        return UNAVAILABLE;
      }
    },
  };
}
