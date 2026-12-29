import type { AiJudge } from "../application/ai-judge";
import { judgeNotSetUp } from "../application/ai-judge-errors";

/** Stands in when no vendor key is configured, so the port answers with a clear error instead of being absent. */
export function createUnavailableJudge(): AiJudge {
  return {
    kind: "anthropic",
    maxCostMicroUsd: () => 0,
    async judge() {
      throw judgeNotSetUp();
    },
  };
}
