import { toListEnvelope } from "@anbase/db";
import { PUSH_SUBSCRIPTION_LIMITS } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { PushSubscriptionView, PushUseCases } from "../../core/push-use-cases";

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const KEY_MAX_CHARS = 256;
const SUBSCRIPTION_ID_MAX_CHARS = 64;

const subscribeBody = z.object({
  endpoint: z.url().max(PUSH_SUBSCRIPTION_LIMITS.endpointChars),
  keys: z.object({
    p256dh: z.string().min(1).max(KEY_MAX_CHARS),
    auth: z.string().min(1).max(KEY_MAX_CHARS),
  }),
  expirationTime: z.number().int().nonnegative().nullable(),
  userAgent: z.string().max(PUSH_SUBSCRIPTION_LIMITS.userAgentChars).optional(),
});

// Any id: one that is not a stored id is not found, never a validation error.
const subscriptionParams = workspaceParams.extend({
  subscriptionId: z.string().min(1).max(SUBSCRIPTION_ID_MAX_CHARS),
});

function toWire(subscription: PushSubscriptionView) {
  return {
    id: subscription.id,
    endpoint: subscription.endpoint,
    userAgent: subscription.userAgent,
    createdAt: subscription.createdAt.toISOString(),
    lastSuccessAt: subscription.lastSuccessAt?.toISOString() ?? null,
  };
}

export interface PushRoutesDeps {
  readonly push: PushUseCases;
  readonly caller: CallerPluginOptions;
}

/** Settings, Notifications: the signed-in member's own browsers subscribed to Web Push. */
export function pushRoutes(deps: PushRoutesDeps) {
  const { push } = deps;
  return new Elysia({ prefix: "/api/workspaces/:workspaceId/push" })
    .use(callerPlugin(deps.caller))
    .get(
      "/config",
      async ({ caller, params: { workspaceId } }) =>
        push.pushConfig(inWorkspace(caller, workspaceId)),
      { params: workspaceParams },
    )
    .get(
      "/subscriptions",
      async ({ caller, params: { workspaceId } }) => {
        const items = await push.listPushSubscriptions(inWorkspace(caller, workspaceId));
        return toListEnvelope({ items: items.map(toWire), hasMore: false, nextCursor: null });
      },
      { params: workspaceParams },
    )
    .post(
      "/subscriptions",
      async ({ caller, params: { workspaceId }, body, set }) => {
        const saved = await push.subscribePush(inWorkspace(caller, workspaceId), body);
        set.status = HTTP_CREATED;
        return toWire(saved);
      },
      { params: workspaceParams, body: subscribeBody },
    )
    .delete(
      "/subscriptions/:subscriptionId",
      async ({ caller, params: { workspaceId, subscriptionId }, set }) => {
        await push.revokePushSubscription(inWorkspace(caller, workspaceId), subscriptionId);
        set.status = HTTP_NO_CONTENT;
      },
      { params: subscriptionParams },
    );
}
