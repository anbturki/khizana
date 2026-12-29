import { ApiError } from "@anbase/query";

export const UNSUBSCRIBE_OUTCOMES = ["ready", "done", "invalid", "limited", "failed"] as const;
export type UnsubscribeOutcome = (typeof UNSUBSCRIBE_OUTCOMES)[number];
export const UNSUBSCRIBE_OUTCOME = {
  ready: "ready",
  done: "done",
  invalid: "invalid",
  limited: "limited",
  failed: "failed",
} as const satisfies Record<UnsubscribeOutcome, UnsubscribeOutcome>;

const HTTP_STATUS = { notFound: 404, unprocessable: 422, tooManyRequests: 429 } as const;
const INVALID_LINK_STATUSES: readonly number[] = [HTTP_STATUS.notFound, HTTP_STATUS.unprocessable];

export interface UnsubscribeState {
  readonly token: string | null;
  readonly isSuccess: boolean;
  readonly error: unknown;
}

function failureOf(error: unknown): UnsubscribeOutcome {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === undefined) return UNSUBSCRIBE_OUTCOME.failed;
  if (INVALID_LINK_STATUSES.includes(status)) return UNSUBSCRIBE_OUTCOME.invalid;
  if (status === HTTP_STATUS.tooManyRequests) return UNSUBSCRIBE_OUTCOME.limited;
  return UNSUBSCRIBE_OUTCOME.failed;
}

/** A missing, expired or tampered link reads as invalid; the api answers 404 for all of them. */
export function unsubscribeOutcome({
  token,
  isSuccess,
  error,
}: UnsubscribeState): UnsubscribeOutcome {
  if (token === null) return UNSUBSCRIBE_OUTCOME.invalid;
  if (isSuccess) return UNSUBSCRIBE_OUTCOME.done;
  if (error !== null) return failureOf(error);
  return UNSUBSCRIBE_OUTCOME.ready;
}
