import type { AnyDurableJob, DurableJob, DurableTrigger, ExecutionKind } from "@anbase/durable";
import type { Logger } from "@anbase/logger";
import { HOST_DURABLE_JOBS, HOST_TICK_CRON } from "@khizana/shared/host";
import { z } from "zod";
import type { JobRuntime } from "../core/use-case-types";

export interface HostDurableJobsOptions {
  /** Resolved per instance, so a Worker can build the runtime inside its binding scope. */
  readonly runtime: () => JobRuntime;
  readonly kind: ExecutionKind;
  readonly clock: () => Date;
  readonly logger: Logger;
}

const runPayload = z.object({ workspaceId: z.string().min(1), runId: z.string().min(1) });

// Workflows retries a failed step 5 times by default, so a run gets 6 attempts
// (developers.cloudflare.com/workflows/build/sleeping-and-retrying/). The in-process executor
// never retries.
export function runAttemptsFor(kind: ExecutionKind): number {
  switch (kind) {
    case "cloudflare_workflows":
      return 6;
    case "in_process":
      return 1;
  }
}

// The in-process executor refuses a job with a cron trigger; tests and Bun call `tick` directly.
function tickTriggers(kind: ExecutionKind): readonly DurableTrigger[] {
  switch (kind) {
    case "cloudflare_workflows":
      return [{ kind: "cron", cron: HOST_TICK_CRON }];
    case "in_process":
      return [];
  }
}

/** `host.run` executes one run by its reference; `host.tick` runs the scheduler every minute. */
export function createHostDurableJobs(options: HostDurableJobsOptions): readonly AnyDurableJob[] {
  const { runtime, clock, logger } = options;

  const run: DurableJob<unknown> = {
    name: HOST_DURABLE_JOBS.run,
    async handler({ input, step }) {
      const ref = runPayload.safeParse(input);
      if (!ref.success) {
        logger.error({ job: HOST_DURABLE_JOBS.run }, "durable run payload rejected");
        return;
      }
      await step.run("execute", async () => {
        await runtime().execute(ref.data);
        return null;
      });
    },
  };

  const tick: DurableJob<unknown> = {
    name: HOST_DURABLE_JOBS.tick,
    triggers: tickTriggers(options.kind),
    async handler({ step }) {
      await step.run("tick", async () => {
        await runtime().tick(clock());
        return null;
      });
    },
  };

  return [run, tick];
}
