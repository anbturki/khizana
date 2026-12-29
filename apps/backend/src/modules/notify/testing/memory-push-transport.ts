import type { ChannelProvider } from "../core/channel-sender.contract";
import {
  PUSH_ANSWERS,
  type PushAnswer,
  type PushRequest,
  type PushTarget,
  type PushTransport,
} from "../core/push-transport";

export interface SentPush {
  readonly target: PushTarget;
  readonly request: PushRequest;
}

export interface MemoryPushTransport extends PushTransport, ChannelProvider {
  /** Every push asked for, answered or not. */
  readonly sent: readonly SentPush[];
  /** The next push to this endpoint gets this answer. */
  answerFor(endpoint: string, answer: PushAnswer): void;
}

const DELIVERED: PushAnswer = { kind: PUSH_ANSWERS.delivered };

/** A push service that delivers everything unless told otherwise. */
export function createMemoryPushTransport(): MemoryPushTransport {
  const sent: SentPush[] = [];
  const planned = new Map<string, PushAnswer>();
  let next: PushAnswer | null = null;
  let delivered = 0;

  function answerTo(endpoint: string): PushAnswer {
    const forEndpoint = planned.get(endpoint);
    if (forEndpoint !== undefined) {
      planned.delete(endpoint);
      return forEndpoint;
    }
    const answer = next ?? DELIVERED;
    next = null;
    return answer;
  }

  return {
    async send(target, request) {
      sent.push({ target, request });
      const answer = answerTo(target.endpoint);
      if (answer.kind === PUSH_ANSWERS.delivered) delivered += 1;
      return answer;
    },
    get sent() {
      return [...sent];
    },
    get delivered() {
      return delivered;
    },
    rejectNext() {
      next = { kind: PUSH_ANSWERS.refused };
    },
    failNext() {
      next = { kind: PUSH_ANSWERS.unavailable };
    },
    answerFor(endpoint, answer) {
      planned.set(endpoint, answer);
    },
  };
}
