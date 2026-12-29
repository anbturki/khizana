import type { Logger } from "@anbase/logger";
import type { JobRuntime } from "../modules/jobs/core/use-case-types";

// HOST_TICK_CRON fires every minute on Workers; the Bun process keeps the same pace.
const TICK_INTERVAL_MS = 60_000;

export interface InProcessTickOptions {
  readonly runtime: Pick<JobRuntime, "tick">;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly intervalMs?: number;
}

/** Bun has no Workflow to fire the host tick, so the process runs it; returns the stop function. */
export function startInProcessTick(options: InProcessTickOptions): () => void {
  let ticking = false;
  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      await options.runtime.tick(options.clock());
    } catch (error) {
      options.logger.error({ err: error }, "in-process tick failed");
    } finally {
      ticking = false;
    }
  };
  const timer = setInterval(tick, options.intervalMs ?? TICK_INTERVAL_MS);
  return () => clearInterval(timer);
}
