export interface JudgeModel {
  /** What the wizard shows. */
  readonly label: string;
  /** Millionths of a US dollar per million tokens. */
  readonly inputPrice: number;
  readonly outputPrice: number;
}

/**
 * Every Claude model the answer check may use, with its own price, because the spending caps are
 * counted from it. Prices: https://platform.claude.com/docs/en/about-claude/pricing (read
 * 2026-12-29). Haiku 5.5 costs more above 100,000 prompt tokens, which an answer never reaches.
 */
export const JUDGE_MODELS = {
  "claude-opus-5-6": { label: "Claude Opus 5.6", inputPrice: 4_000_000, outputPrice: 20_000_000 },
  "claude-opus-5-5": { label: "Claude Opus 5.5", inputPrice: 4_000_000, outputPrice: 20_000_000 },
  "claude-sonnet-5-6": {
    label: "Claude Sonnet 5.6",
    inputPrice: 2_000_000,
    outputPrice: 10_000_000,
  },
  "claude-sonnet-5-5": {
    label: "Claude Sonnet 5.5",
    inputPrice: 2_000_000,
    outputPrice: 10_000_000,
  },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5", inputPrice: 100_000, outputPrice: 500_000 },
} as const satisfies Record<string, JudgeModel>;

export type JudgeModelId = keyof typeof JUDGE_MODELS;
export const JUDGE_MODEL_IDS = Object.keys(JUDGE_MODELS) as [JudgeModelId, ...JudgeModelId[]];
export const DEFAULT_JUDGE_MODEL = "claude-opus-5-5" satisfies JudgeModelId;
