import type { AiJudgeKind, AiVerdict } from "@khizana/shared/host";

export interface JudgeCriterion {
  readonly id: string;
  readonly description: string;
}

export interface JudgeRubric {
  readonly id: string;
  readonly instructions: string;
  readonly criteria: readonly JudgeCriterion[];
}

export interface JudgeRequest {
  readonly rubric: JudgeRubric;
  readonly text: string;
}

export interface RawVerdict {
  readonly criterion: string;
  readonly verdict: AiVerdict;
  readonly note: string;
}

export interface RawJudgement {
  readonly verdicts: readonly RawVerdict[];
  readonly coaching: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** What the call cost, in millionths of a dollar, by the vendor's price list. */
  readonly costMicroUsd: number;
}

/** One vendor's model behind one interface; the use case checks and records whatever it returns. */
export interface AiJudge {
  readonly kind: AiJudgeKind;
  /** The most one call for this request can cost, so a caller can reserve it before asking. */
  maxCostMicroUsd(request: JudgeRequest): number;
  judge(request: JudgeRequest): Promise<RawJudgement>;
}

export interface RubricCatalog {
  find(app: string, rubricId: string): JudgeRubric | null;
}
