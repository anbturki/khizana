import { ConflictError, ProviderFailureError, RateLimitedError } from "@anbase/errors";
import { AI_JUDGE_ERROR_CODES } from "@khizana/shared/host";

/** A failure of a call the vendor may already have billed; `billedMicroUsd` is 0 when it was not. */
export class JudgeFailure extends ProviderFailureError {
  readonly billedMicroUsd: number;

  constructor(message: string, code: string, billedMicroUsd: number) {
    super(message, undefined, code);
    this.billedMicroUsd = billedMicroUsd;
  }
}

export function judgeUnavailable(billedMicroUsd = 0): JudgeFailure {
  return new JudgeFailure(
    "The structure check is not available right now.",
    AI_JUDGE_ERROR_CODES.unavailable,
    billedMicroUsd,
  );
}

export function judgeNotSetUp(): ConflictError {
  return new ConflictError("Structure checks are not set up on this server.");
}

export function judgeRefused(billedMicroUsd = 0): JudgeFailure {
  return new JudgeFailure(
    "The model declined to check this text.",
    AI_JUDGE_ERROR_CODES.refused,
    billedMicroUsd,
  );
}

export function judgeInvalidOutput(billedMicroUsd = 0): JudgeFailure {
  return new JudgeFailure(
    "The structure check returned an answer Khizana could not use.",
    AI_JUDGE_ERROR_CODES.invalidOutput,
    billedMicroUsd,
  );
}

export function dailyCapReached(retryAfterMs: number): RateLimitedError {
  return new RateLimitedError(
    retryAfterMs,
    "The daily limit for structure checks is reached. Try again tomorrow.",
    undefined,
    AI_JUDGE_ERROR_CODES.dailyCap,
  );
}

export function globalCapReached(retryAfterMs: number): RateLimitedError {
  return new RateLimitedError(
    retryAfterMs,
    "Structure checks are paused for today. Try again tomorrow.",
    undefined,
    AI_JUDGE_ERROR_CODES.globalCap,
  );
}
