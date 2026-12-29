import type { AiJudge, JudgeRequest, RawJudgement } from "../application/ai-judge";

export interface ScriptedJudge extends AiJudge {
  readonly requests: readonly JudgeRequest[];
  reply(next: RawJudgement | Error): void;
}

export const MAX_COST_MICRO_USD = 1_000;

export const HIT_ALL = (request: JudgeRequest): RawJudgement => ({
  verdicts: request.rubric.criteria.map((criterion) => ({
    criterion: criterion.id,
    verdict: "hit",
    note: "ok",
  })),
  coaching: "Good.",
  inputTokens: 100,
  outputTokens: 50,
  costMicroUsd: 1_400,
});

/** Answers each call from a queue, or hits every criterion when the queue is empty. */
export function createScriptedJudge(): ScriptedJudge {
  const requests: JudgeRequest[] = [];
  const queue: (RawJudgement | Error)[] = [];
  return {
    kind: "anthropic",
    maxCostMicroUsd: () => MAX_COST_MICRO_USD,
    get requests() {
      return [...requests];
    },
    reply(next) {
      queue.push(next);
    },
    async judge(request) {
      requests.push(request);
      const next = queue.shift() ?? HIT_ALL(request);
      if (next instanceof Error) throw next;
      return next;
    },
  };
}
