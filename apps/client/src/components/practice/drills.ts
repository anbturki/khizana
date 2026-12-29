import { type Call, MOVES } from "@khizana/mini-app-client-call-practice";
import type { KeyPhrase } from "./shared";

/** One thing to type: a client message and the reply, or a single phrase or move to drill. */
export interface Drill {
  readonly id: string;
  readonly call: Call;
  /** What the client said, or what to produce. */
  readonly prompt: string;
  readonly label: string;
  readonly target: string;
  readonly segments: readonly { readonly move: string; readonly text: string }[];
  readonly phrases: readonly KeyPhrase[];
  /** Set when the reply is scheduled by the host (whole replies only). */
  readonly reply: { readonly callId: string; readonly replyId: string } | null;
}

export interface ReplyRef {
  readonly callId: string;
  readonly replyId: string;
}

export function replyDrills(calls: readonly Call[], refs: readonly ReplyRef[]): Drill[] {
  return refs.flatMap((ref) => {
    const call = calls.find((c) => c.id === ref.callId);
    const reply = call?.replies.find((r) => r.id === ref.replyId);
    if (call === undefined || reply === undefined) return [];
    return [
      {
        id: `${call.id}:${reply.id}`,
        call,
        prompt: reply.clientMessage,
        label: call.topic,
        target: reply.segments.map((s) => s.text).join(" "),
        segments: reply.segments,
        phrases: reply.keyPhrases,
        reply: { callId: call.id, replyId: reply.id },
      },
    ];
  });
}

export function allReplyDrills(call: Call): Drill[] {
  return replyDrills(
    [call],
    call.replies.map((r) => ({ callId: call.id, replyId: r.id })),
  );
}

export function phraseDrills(call: Call): Drill[] {
  return call.replies.flatMap((reply) =>
    reply.keyPhrases.map((phrase) => ({
      id: `${call.id}:${reply.id}:${phrase.phrase}`,
      call,
      prompt: phrase.meaning,
      label: call.topic,
      target: phrase.phrase,
      segments: [],
      phrases: [phrase],
      reply: null,
    })),
  );
}

export function moveDrills(call: Call): Drill[] {
  return call.replies.flatMap((reply) =>
    reply.segments.map((segment, i) => ({
      id: `${call.id}:${reply.id}:${i}`,
      call,
      prompt: MOVES.find((m) => m.id === segment.move)?.does ?? segment.move,
      label: call.topic,
      target: segment.text,
      segments: [segment],
      phrases: reply.keyPhrases.filter((p) => segment.text.includes(p.phrase)),
      reply: null,
    })),
  );
}
