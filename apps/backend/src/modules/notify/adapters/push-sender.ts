import { ProviderFailureError, RateLimitedError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import type { OutboundChannel, SendOutcome } from "@khizana/shared/host";
import type { ChannelSender, OutboundMessage } from "../core/channel-sender";
import type { PushSubscriptionRow, PushSubscriptionStore } from "../core/push-subscriptions";
import {
  PUSH_ANSWERS,
  type PushAnswer,
  type PushRequest,
  type PushTransport,
  type PushUrgency,
} from "../core/push-transport";

export const PUSH_CHANNEL = "push" satisfies OutboundChannel;
const OUTCOME = {
  sent: "sent",
  noAddress: "no_address",
  rejected: "rejected",
} as const satisfies Record<string, SendOutcome>;

// The library pads every record to 4096 octets, which leaves this much for the plaintext.
export const PUSH_PAYLOAD_MAX_BYTES = 3_993;
export const PUSH_TTL_SECONDS = 86_400;
const PUSH_URGENCY = "normal" satisfies PushUrgency;
const TRUNCATION_MARK = "...";
const QUOTES_BYTES = 2;
const encoder = new TextEncoder();

interface PushPayload {
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly notificationId: string;
}

export interface PushSenderDeps {
  readonly subscriptions: PushSubscriptionStore;
  readonly transport: PushTransport;
  readonly clock: () => Date;
  readonly logger: Logger;
}

function byteLength(text: string): number {
  return encoder.encode(text).length;
}

/** Bytes the text takes inside the JSON payload, escapes included. */
function jsonBytes(text: string): number {
  return byteLength(JSON.stringify(text)) - QUOTES_BYTES;
}

/** Cut at a code point so the text and the mark fit `room` bytes once encoded as JSON. */
function fitBody(body: string, room: number): string {
  if (jsonBytes(body) <= room) return body;
  const budget = room - jsonBytes(TRUNCATION_MARK);
  let kept = "";
  let used = 0;
  for (const codePoint of body) {
    const size = jsonBytes(codePoint);
    if (used + size > budget) break;
    kept += codePoint;
    used += size;
  }
  return kept + TRUNCATION_MARK;
}

/** The body is cut so the JSON stays within what an encrypted push may carry. */
function renderPushPayload(message: OutboundMessage): string {
  const payload: PushPayload = {
    title: message.title,
    body: "",
    url: message.openUrl,
    notificationId: message.notificationId,
  };
  const room = PUSH_PAYLOAD_MAX_BYTES - byteLength(JSON.stringify(payload));
  return JSON.stringify({ ...payload, body: fitBody(message.body, room) });
}

/** RFC 8030 section 5.4 allows 32 base64url characters: a UUID without its dashes. */
function pushTopic(notificationId: string): string {
  return notificationId.replaceAll("-", "");
}

function longestWait(answers: readonly PushAnswer[]): number | undefined {
  const waits: number[] = [];
  for (const answer of answers) {
    if (answer.kind !== PUSH_ANSWERS.throttled || answer.retryAfterMs === undefined) continue;
    waits.push(answer.retryAfterMs);
  }
  if (!waits.length) return undefined;
  return Math.max(...waits);
}

/** One success is enough; otherwise a retryable answer retries the run, and only refusals reject it. */
function outcomeOf(answers: readonly PushAnswer[]): SendOutcome {
  const kinds = new Set(answers.map((answer) => answer.kind));
  if (kinds.has(PUSH_ANSWERS.delivered)) return OUTCOME.sent;
  if (kinds.has(PUSH_ANSWERS.throttled)) throw new RateLimitedError(longestWait(answers));
  if (kinds.has(PUSH_ANSWERS.unavailable)) {
    throw new ProviderFailureError("A push service did not take the message.");
  }
  return OUTCOME.rejected;
}

/** One push to each of the recipient's subscribed browsers in the message's workspace. */
export function createPushSender(deps: PushSenderDeps): ChannelSender {
  const { subscriptions, transport, clock, logger } = deps;

  async function deliver(
    subscription: PushSubscriptionRow,
    request: PushRequest,
    notificationId: string,
  ): Promise<PushAnswer> {
    const answer = await transport.send(subscription, request);
    const subscriptionId = subscription.id;
    switch (answer.kind) {
      case PUSH_ANSWERS.delivered:
        await subscriptions.recordSuccess(subscriptionId, clock());
        break;
      case PUSH_ANSWERS.gone:
        logger.info({ notificationId, subscriptionId }, "push subscription gone, removed");
        await subscriptions.remove(subscriptionId);
        break;
      case PUSH_ANSWERS.refused:
      case PUSH_ANSWERS.throttled:
      case PUSH_ANSWERS.unavailable:
        logger.warn({ notificationId, subscriptionId, answer: answer.kind }, "push not delivered");
        await subscriptions.recordFailure(subscriptionId);
        break;
    }
    return answer;
  }

  return {
    channel: PUSH_CHANNEL,
    async send(message, recipient) {
      const held = await subscriptions.listFor(message.workspaceId, recipient.userId);
      if (!held.length) return OUTCOME.noAddress;
      const request: PushRequest = {
        payload: renderPushPayload(message),
        ttlSeconds: PUSH_TTL_SECONDS,
        urgency: PUSH_URGENCY,
        topic: pushTopic(message.notificationId),
      };
      const answers = await Promise.all(
        held.map((subscription) => deliver(subscription, request, message.notificationId)),
      );
      return outcomeOf(answers);
    },
  };
}
