import { OPERATION_ACCESS, PLATFORM_APP } from "@khizana/shared/host";
import { z } from "zod";
import type { PushSubscriptionView, PushUseCases } from "../../../notify/core/push-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { ANY_MEMBER, confirmParam, isoOrNull } from "./tool-params";

export const PUSH_TOOL_NAMES = {
  list: "platform_list_push_subscriptions",
  revoke: "platform_revoke_push_subscription",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;

export interface PushToolDeps {
  readonly push: Pick<PushUseCases, "listPushSubscriptions" | "revokePushSubscription">;
}

function toItem(subscription: PushSubscriptionView) {
  return {
    id: subscription.id,
    userAgent: subscription.userAgent,
    createdAt: subscription.createdAt.toISOString(),
    lastSuccessAt: isoOrNull(subscription.lastSuccessAt),
  };
}

function list(deps: PushToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PUSH_TOOL_NAMES.list,
      title: "List push subscriptions",
      description:
        "Lists the browsers and devices where the user turned on push notifications in this " +
        "workspace, with when each last received one. Use it when the user asks where they get " +
        "push notifications, or before removing one. The push address itself is never shown.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({
        items: z.array(
          z.object({
            id: z.string(),
            userAgent: z.string().nullable().describe("The browser that subscribed, if it said."),
            createdAt: z.string(),
            lastSuccessAt: z.string().nullable(),
          }),
        ),
      }),
    },
    async (ctx) => {
      const items = await deps.push.listPushSubscriptions(ctx.call);
      return { output: { items: items.map(toItem) }, refs: [] };
    },
  );
}

function revoke(deps: PushToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: PUSH_TOOL_NAMES.revoke,
      title: "Remove a push subscription",
      description:
        "Stops push notifications to one of the user's browsers or devices listed by " +
        `${PUSH_TOOL_NAMES.list}. Use it when the user asks to stop push notifications on a ` +
        "device; turning push back on needs that browser. Needs confirm: true.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: true,
      idempotent: false,
      input: z
        .object({
          subscriptionId: z.uuid().describe("The subscription's id."),
          confirm: confirmParam,
        })
        .strict(),
      output: z.object({ subscriptionId: z.string(), revoked: z.boolean() }),
    },
    async (ctx, input) => {
      await deps.push.revokePushSubscription(ctx.call, input.subscriptionId);
      return { output: { subscriptionId: input.subscriptionId, revoked: true }, refs: [] };
    },
  );
}

export function createPushTools(deps: PushToolDeps): readonly McpTool[] {
  return [list(deps), revoke(deps)];
}
