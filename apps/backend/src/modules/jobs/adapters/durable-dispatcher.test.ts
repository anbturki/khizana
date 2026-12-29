import { describe, expect, mock, test } from "bun:test";
import {
  cloudflareWorkflowsExecutor,
  type DurableExecutor,
  inProcessExecutor,
  runDurableJob,
  type WorkflowBindingLike,
  type WorkflowJobParams,
  type WorkflowStepConfigLike,
  type WorkflowStepLike,
  workflowSchedules,
} from "@anbase/durable";
import { memoryRateLimiter, type RateLimiterPort } from "@anbase/rate-limit";
import { HOST_DURABLE_JOBS, HOST_TICK_CRON } from "@khizana/shared/host";
import type { JobRuntime, RunRef } from "../core/use-case-types";
import { logger } from "../testing/job-harness";
import { createDurableRunDispatcher, RUN_DISPATCH_PACE } from "./durable-dispatcher";
import { createHostDurableJobs, runAttemptsFor } from "./durable-jobs";

const INSTANCE_ID = "instance-1";
const NOW = new Date("2026-09-28T10:00:00.000Z");
const FIRST: RunRef = { workspaceId: "ws-a", runId: "run-1" };
const SECOND: RunRef = { workspaceId: "ws-a", runId: "run-2" };
const REFS: readonly RunRef[] = [FIRST, SECOND];

function fakeRuntime() {
  return {
    execute: mock<JobRuntime["execute"]>(async () => {}),
    tick: mock<JobRuntime["tick"]>(async () => {}),
  } satisfies JobRuntime;
}

function fakeRuns() {
  return {
    markDispatched: mock(async (_refs: readonly RunRef[], _at: Date) => {}),
    markDispatchFailed: mock(async (_refs: readonly RunRef[], _at: Date) => {}),
  };
}

// The shape of anbase's own Workflows test double: ids are unique, and `get` finds created ones.
function fakeWorkflow(): WorkflowBindingLike & { readonly created: WorkflowJobParams[] } {
  const ids: string[] = [];
  const created: WorkflowJobParams[] = [];
  return {
    created,
    async create({ id, params }) {
      if (ids.includes(id)) throw new Error("instance already exists");
      ids.push(id);
      created.push(params);
      return {};
    },
    async get(id) {
      if (!ids.includes(id)) throw new Error("instance not found");
      return { sendEvent: async () => {} };
    },
  };
}

function passThroughStep(): WorkflowStepLike {
  return {
    do: <T>(
      _name: string,
      configOrCallback: WorkflowStepConfigLike | (() => Promise<T>),
      callback?: () => Promise<T>,
    ): Promise<T> => {
      const work = typeof configOrCallback === "function" ? configOrCallback : callback;
      if (work === undefined) throw new Error("a step needs a callback");
      return work();
    },
    sleep: async () => {},
    waitForEvent: async () => ({ payload: null }),
  };
}

const unpaced: RateLimiterPort = {
  kind: "memory",
  admit: async () => ({ allowed: true }),
  reset: async () => {},
};

function dispatcherOver(executor: Pick<DurableExecutor, "dispatch">, runs = fakeRuns()) {
  const dispatcher = createDurableRunDispatcher({
    executor,
    runs,
    clock: () => NOW,
    logger,
    pace: unpaced,
    sleep: async () => {},
  });
  return { dispatcher, runs };
}

function refsOf(count: number): RunRef[] {
  return Array.from({ length: count }, (_, index) => ({
    workspaceId: "ws-a",
    runId: `run-${index}`,
  }));
}

describe("durable run dispatcher", () => {
  test("in process, host.run executes each run once and every run is marked dispatched", async () => {
    const runtime = fakeRuntime();
    const executor = inProcessExecutor();
    executor.register(
      createHostDurableJobs({
        runtime: () => runtime,
        kind: executor.kind,
        clock: () => NOW,
        logger,
      }),
    );
    const { dispatcher, runs } = dispatcherOver(executor);

    await dispatcher.dispatch(REFS);

    expect(runtime.execute.mock.calls.map(([ref]) => ref)).toEqual([...REFS]);
    expect(runs.markDispatched).toHaveBeenCalledWith([...REFS], NOW);
  });

  test("a run that fails to dispatch stays pending, moved behind the others for the tick", async () => {
    const executor = {
      dispatch: mock(async (_event: string, data: unknown) => {
        if (JSON.stringify(data) === JSON.stringify(SECOND)) throw new Error("create failed");
        return { started: true };
      }),
    };
    const { dispatcher, runs } = dispatcherOver(executor);

    await dispatcher.dispatch(REFS);

    expect(runs.markDispatched).toHaveBeenCalledWith([FIRST], NOW);
    expect(runs.markDispatchFailed).toHaveBeenCalledWith([SECOND], NOW);
  });

  test("on Workflows, a recovered run starts a new instance with the same payload", async () => {
    const workflow = fakeWorkflow();
    const { dispatcher } = dispatcherOver(cloudflareWorkflowsExecutor({ workflow }));

    await dispatcher.dispatch([FIRST]);
    await dispatcher.dispatch([{ ...FIRST, recovery: 1 }]);
    await dispatcher.dispatch([{ ...FIRST, recovery: 1 }]);

    const sent = { event: HOST_DURABLE_JOBS.run, data: FIRST };
    expect(workflow.created).toEqual([sent, sent]);
  });

  test("instances start no faster than the pace allows, and every run is still sent", async () => {
    let elapsedMs = 0;
    const startedAt: number[] = [];
    const executor = {
      dispatch: mock(async () => {
        startedAt.push(elapsedMs);
        return { started: true };
      }),
    };
    const runs = fakeRuns();
    const dispatcher = createDurableRunDispatcher({
      executor,
      runs,
      clock: () => NOW,
      logger,
      pace: memoryRateLimiter({ ...RUN_DISPATCH_PACE, now: () => elapsedMs }),
      sleep: async (ms) => {
        elapsedMs += ms;
      },
    });
    const refs = refsOf(RUN_DISPATCH_PACE.limit * 2 + 1);

    await dispatcher.dispatch(refs);

    const perWindow = new Map<number, number>();
    for (const at of startedAt) {
      const windowStart = at - (at % RUN_DISPATCH_PACE.windowMs);
      perWindow.set(windowStart, (perWindow.get(windowStart) ?? 0) + 1);
    }
    expect([...perWindow.values()]).toEqual([RUN_DISPATCH_PACE.limit, RUN_DISPATCH_PACE.limit, 1]);
    expect(runs.markDispatched).toHaveBeenCalledWith(refs, NOW);
  });

  test("the pace holds across dispatches, as the tick's phases make one after another", async () => {
    let elapsedMs = 0;
    const sleeps: number[] = [];
    const dispatcher = createDurableRunDispatcher({
      executor: { dispatch: async () => ({ started: true }) },
      runs: fakeRuns(),
      clock: () => NOW,
      logger,
      pace: memoryRateLimiter({ ...RUN_DISPATCH_PACE, now: () => elapsedMs }),
      sleep: async (ms) => {
        sleeps.push(ms);
        elapsedMs += ms;
      },
    });

    await dispatcher.dispatch(refsOf(RUN_DISPATCH_PACE.limit));
    expect(sleeps).toEqual([]);
    await dispatcher.dispatch(refsOf(1));
    expect(sleeps).toEqual([RUN_DISPATCH_PACE.windowMs]);
  });

  test("on Workflows, dispatching the same run twice makes one instance", async () => {
    const workflow = fakeWorkflow();
    const executor = cloudflareWorkflowsExecutor({ workflow });
    const { dispatcher } = dispatcherOver(executor);

    await dispatcher.dispatch([FIRST]);
    await dispatcher.dispatch([FIRST]);

    expect(workflow.created).toEqual([{ event: HOST_DURABLE_JOBS.run, data: FIRST }]);
  });
});

describe("host durable jobs", () => {
  test("on Workflows the tick carries the host cron, which is the only schedule", () => {
    const jobs = createHostDurableJobs({
      runtime: fakeRuntime,
      kind: "cloudflare_workflows",
      clock: () => NOW,
      logger,
    });
    expect(workflowSchedules(jobs)).toEqual([HOST_TICK_CRON]);
  });

  test("in process there is no cron, so the executor accepts the jobs", () => {
    const jobs = createHostDurableJobs({
      runtime: fakeRuntime,
      kind: "in_process",
      clock: () => NOW,
      logger,
    });
    expect(workflowSchedules(jobs)).toEqual([]);
    expect(() => inProcessExecutor().register(jobs)).not.toThrow();
  });

  test("a scheduled instance ticks, a run instance executes its run, a bad payload does nothing", async () => {
    const runtime = fakeRuntime();
    const jobs = createHostDurableJobs({
      runtime: () => runtime,
      kind: "cloudflare_workflows",
      clock: () => NOW,
      logger,
    });

    await runDurableJob(
      jobs,
      { instanceId: INSTANCE_ID, payload: undefined, schedule: { cron: HOST_TICK_CRON } },
      passThroughStep(),
    );
    expect(runtime.tick).toHaveBeenCalledWith(NOW);

    const payload = { event: HOST_DURABLE_JOBS.run, data: FIRST };
    await runDurableJob(jobs, { instanceId: INSTANCE_ID, payload }, passThroughStep());
    expect(runtime.execute).toHaveBeenCalledWith(FIRST);

    const bad = { event: HOST_DURABLE_JOBS.run, data: { runId: 7 } };
    await runDurableJob(jobs, { instanceId: INSTANCE_ID, payload: bad }, passThroughStep());
    expect(runtime.execute).toHaveBeenCalledTimes(1);
  });

  test("attempts follow each runtime's retries", () => {
    expect(runAttemptsFor("cloudflare_workflows")).toBe(6);
    expect(runAttemptsFor("in_process")).toBe(1);
  });
});
