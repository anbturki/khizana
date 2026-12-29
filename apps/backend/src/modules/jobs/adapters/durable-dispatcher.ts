import type { DurableExecutor } from "@anbase/durable";
import type { Logger } from "@anbase/logger";
import type { MemoryRateLimiterOptions, RateLimiterPort } from "@anbase/rate-limit";
import { HOST_DURABLE_JOBS } from "@khizana/shared/host";
import type { JobRunRepository } from "../core/job-store";
import type { RunDispatcher, RunRef } from "../core/use-case-types";

export interface DurableRunDispatcherDeps {
  readonly executor: Pick<DurableExecutor, "dispatch">;
  readonly runs: Pick<JobRunRepository, "markDispatched" | "markDispatchFailed">;
  readonly clock: () => Date;
  readonly logger: Logger;
  /** Admits each instance this dispatcher starts; a refusal waits its retry delay, then asks again. */
  readonly pace: RateLimiterPort;
  readonly sleep: (ms: number) => Promise<void>;
}

// Workflows refuses instances created faster than its per-workflow rate, and every dispatcher
// shares the one workflow, so each keeps well under that rate on its own.
export const RUN_DISPATCH_PACE = {
  limit: 40,
  windowMs: 1_000,
} as const satisfies Pick<MemoryRateLimiterOptions, "limit" | "windowMs">;

const RECOVERY_SEPARATOR = ":";
const PACE_KEY = "run-dispatch";

// A recovered run needs a new instance, and the runtime dedupes instances by this key.
function dedupeKeyOf(ref: RunRef): string {
  if (ref.recovery === undefined) return ref.runId;
  return [ref.runId, ref.recovery].join(RECOVERY_SEPARATOR);
}

/**
 * One durable instance per run, keyed by the run id so a repeat dispatch is a no-op where the
 * runtime dedupes. A run that fails to dispatch stays pending for the tick to send again.
 */
export function createDurableRunDispatcher(deps: DurableRunDispatcherDeps): RunDispatcher {
  const { executor, logger } = deps;

  async function admitted(): Promise<void> {
    for (;;) {
      const admission = await deps.pace.admit(PACE_KEY);
      if (admission.allowed) return;
      await deps.sleep(admission.retryAfterMs);
    }
  }

  async function trySend(ref: RunRef): Promise<boolean> {
    const payload = { workspaceId: ref.workspaceId, runId: ref.runId };
    try {
      await executor.dispatch(HOST_DURABLE_JOBS.run, payload, { dedupeKey: dedupeKeyOf(ref) });
      return true;
    } catch (error) {
      logger.warn({ err: error, runId: ref.runId }, "run dispatch failed; the tick retries it");
      return false;
    }
  }

  return {
    async dispatch(refs) {
      const attempts: Promise<boolean>[] = [];
      for (const ref of refs) {
        await admitted();
        attempts.push(trySend(ref));
      }
      const outcomes = await Promise.all(attempts);
      const sent = refs.filter((_, index) => outcomes[index] === true);
      const unsent = refs.filter((_, index) => outcomes[index] !== true);
      const at = deps.clock();
      if (sent.length) await deps.runs.markDispatched(sent, at);
      if (unsent.length) await deps.runs.markDispatchFailed(unsent, at);
    },
  };
}
