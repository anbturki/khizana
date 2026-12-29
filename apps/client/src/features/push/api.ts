import type { OutboundChannel } from "@khizana/shared/host";
import { z } from "zod";
import type { PushSubscriptionWire } from "@/features/pwa/push-subscription";
import { contractRequest } from "@/lib/contract-fetch";
import { listEnvelope } from "@/lib/list-envelope";

export const PUSH_CHANNEL = "push" satisfies OutboundChannel;

const configSchema = z.object({ enabled: z.boolean(), publicKey: z.string().nullable() });
const subscriptionSchema = z.object({
  id: z.string(),
  endpoint: z.string(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  lastSuccessAt: z.string().nullable(),
});
const subscriptionPageSchema = listEnvelope(subscriptionSchema);

export type PushConfig = z.output<typeof configSchema>;
export type PushSubscriptionItem = z.output<typeof subscriptionSchema>;
export type PushSubscriptionPage = z.output<typeof subscriptionPageSchema>;

export interface SubscribeInput extends PushSubscriptionWire {
  readonly userAgent: string;
}

function pushPath(workspaceId: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/push`;
}

export const pushApi = {
  config: (workspaceId: string) => contractRequest(configSchema, `${pushPath(workspaceId)}/config`),

  list: (workspaceId: string) =>
    contractRequest(subscriptionPageSchema, `${pushPath(workspaceId)}/subscriptions`),

  subscribe: (workspaceId: string, input: SubscribeInput) =>
    contractRequest(subscriptionSchema, `${pushPath(workspaceId)}/subscriptions`, {
      method: "POST",
      body: input,
    }),

  revoke: (workspaceId: string, subscriptionId: string) =>
    contractRequest(
      z.null(),
      `${pushPath(workspaceId)}/subscriptions/${encodeURIComponent(subscriptionId)}`,
      { method: "DELETE" },
    ),
};
