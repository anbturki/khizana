export const AI_JUDGE_KINDS = ["anthropic"] as const;
export type AiJudgeKind = (typeof AI_JUDGE_KINDS)[number];
export const DEFAULT_AI_JUDGE_KIND = "anthropic" satisfies AiJudgeKind;

export const AI_VERDICTS = ["hit", "partly", "miss"] as const;
export type AiVerdict = (typeof AI_VERDICTS)[number];

export const RUBRIC_ID_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

export const AI_JUDGE_LIMITS = {
  textMaxChars: 4_000,
  instructionsMaxChars: 2_000,
  criteriaMax: 8,
  rubricsPerAppMax: 10,
  perMemberPerHour: 30,
  rateWindowMs: 3_600_000,
  dailySpendCapMicroUsd: 1_000_000,
  globalDailySpendCapMicroUsd: 20_000_000,
} as const;

export const AI_JUDGE_ERROR_CODES = {
  unavailable: "ai_judge.unavailable",
  refused: "ai_judge.refused",
  invalidOutput: "ai_judge.invalid_output",
  dailyCap: "ai_judge.daily_cap",
  globalCap: "ai_judge.global_cap",
} as const;
export type AiJudgeErrorCode = (typeof AI_JUDGE_ERROR_CODES)[keyof typeof AI_JUDGE_ERROR_CODES];
