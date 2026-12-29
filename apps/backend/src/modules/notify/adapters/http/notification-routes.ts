import { createHash } from "node:crypto";
import { toListEnvelope } from "@anbase/db";
import { RATE_LIMIT_SUBJECT_KINDS, rateLimitGuard, requestIdPlugin } from "@anbase/elysia";
import type { RateLimiterPort } from "@anbase/rate-limit";
import {
  ALL_CATEGORIES_SCOPE,
  HOST_LIMITS,
  type HostLimits,
  NOTIFICATION_SETTING_SCOPES,
  NOTIFY_CHANNELS,
} from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { cursorParam } from "../../../shared/http/request-input";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { NotificationView, NotifyUseCases } from "../../core/use-case-types";

const HTTP_NO_CONTENT = 204;
const NOTIFICATION_ID_MAX_CHARS = 64;
const APP_ID_MAX_CHARS = 64;
const TOKEN_MAX_CHARS = 1_024;
// RFC 8058 section 3.2: the one-click POST body is fixed and carries nothing to read.
const UNPARSED_BODY = "none";
const UNSUBSCRIBE_RATE_KEY = "notify_unsubscribe";
const [, BY_KEY] = RATE_LIMIT_SUBJECT_KINDS;
const TOKEN_PARAM = "token";
const TOKEN_DIGEST = "sha256";
const DIGEST_ENCODING = "hex";

/** Per link: a mail client acting on one link sends a single request. */
export const UNSUBSCRIBE_RATE_LIMIT = { limit: 10, windowMs: 60_000 } as const;

// Mailbox providers fetch links from shared addresses, so the bucket is the link, never the IP.
// It is a digest because the limiter stores its keys, and the token is a credential.
function tokenBucket(request: Request): string | undefined {
  const token = new URL(request.url).searchParams.get(TOKEN_PARAM);
  if (token === null) return undefined;
  return createHash(TOKEN_DIGEST).update(token).digest(DIGEST_ENCODING);
}

const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

function schemas(limits: HostLimits) {
  return {
    list: z.object({
      unread: z.stringbool().default(false),
      cursor: cursorParam.optional(),
      limit: z.coerce.number().int().min(1).max(limits.notificationsMaxPageSize).optional(),
    }),
    markRead: z.union([
      z
        .object({
          ids: z
            .array(z.string().min(1).max(NOTIFICATION_ID_MAX_CHARS))
            .min(1)
            .max(limits.notificationsMaxPageSize),
        })
        .strict(),
      z.object({ before: instant }).strict(),
    ]),
    setting: z.object({
      app: z.string().min(1).max(APP_ID_MAX_CHARS),
      category: z.enum(NOTIFICATION_SETTING_SCOPES).default(ALL_CATEGORIES_SCOPE),
      channel: z.enum(NOTIFY_CHANNELS),
      enabled: z.boolean(),
    }),
    unsubscribe: z.object({ token: z.string().min(1).max(TOKEN_MAX_CHARS) }),
  };
}

function toWire(notification: NotificationView) {
  return {
    id: notification.id,
    app: notification.app,
    title: notification.title,
    body: notification.body,
    subject: notification.subject,
    createdAt: notification.createdAt.toISOString(),
    readAt: notification.readAt?.toISOString() ?? null,
  };
}

export interface NotificationRoutesDeps {
  readonly notify: NotifyUseCases;
  readonly caller: CallerPluginOptions;
  readonly limits?: HostLimits;
}

/** The signed-in member's own inbox and channel settings. */
export function notificationRoutes(deps: NotificationRoutesDeps) {
  const { notify } = deps;
  const parse = schemas(deps.limits ?? HOST_LIMITS);

  return new Elysia({ prefix: "/api/workspaces/:workspaceId" })
    .use(callerPlugin(deps.caller))
    .get(
      "/notifications",
      async ({ caller, params: { workspaceId }, query }) => {
        const page = await notify.listNotifications(inWorkspace(caller, workspaceId), {
          unreadOnly: query.unread,
          cursor: query.cursor,
          limit: query.limit,
        });
        return toListEnvelope({ ...page, items: page.items.map(toWire) });
      },
      { params: workspaceParams, query: parse.list },
    )
    .post(
      "/notifications/mark_read",
      async ({ caller, params: { workspaceId }, body }) =>
        notify.markRead(inWorkspace(caller, workspaceId), body),
      { params: workspaceParams, body: parse.markRead },
    )
    .get(
      "/notification_settings",
      async ({ caller, params: { workspaceId } }) => ({
        data: await notify.listSettings(inWorkspace(caller, workspaceId)),
      }),
      { params: workspaceParams },
    )
    .put(
      "/notification_settings",
      async ({ caller, params: { workspaceId }, body }) =>
        notify.setSetting(inWorkspace(caller, workspaceId), body),
      { params: workspaceParams, body: parse.setting },
    );
}

export interface UnsubscribeRoutesDeps {
  readonly notify: Pick<NotifyUseCases, "unsubscribe" | "previewUnsubscribe">;
  /** Counts `UNSUBSCRIBE_RATE_LIMIT` per unsubscribe link. */
  readonly rateLimiter: RateLimiterPort;
}

const unsubscribeRateLimit = {
  key: UNSUBSCRIBE_RATE_KEY,
  subject: { by: BY_KEY, from: tokenBucket },
};

/** Public: the signed token in the link is the only authority, and GET never acts. */
export function unsubscribeRoutes(deps: UnsubscribeRoutesDeps) {
  const parse = schemas(HOST_LIMITS);
  return new Elysia({ prefix: "/api/notifications" })
    .use(requestIdPlugin)
    .use(rateLimitGuard(deps.rateLimiter))
    .post(
      "/unsubscribe",
      async ({ query, requestId, set }) => {
        await deps.notify.unsubscribe({ token: query.token, requestId });
        set.status = HTTP_NO_CONTENT;
      },
      { query: parse.unsubscribe, parse: UNPARSED_BODY, rateLimit: unsubscribeRateLimit },
    )
    .get("/unsubscribe/preview", async ({ query }) => deps.notify.previewUnsubscribe(query.token), {
      query: parse.unsubscribe,
      rateLimit: unsubscribeRateLimit,
    });
}
