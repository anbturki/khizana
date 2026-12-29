import type { MemoryTransaction } from "../../shared/testing/memory-unit-of-work";
import type { NewJobRun, RunDispatcher, RunQueue, RunRef } from "../core/use-case-types";

export interface MemoryRuns {
  /** Runs whose unit of work committed. */
  readonly queued: readonly NewJobRun[];
  readonly dispatched: readonly RunRef[];
  inTransaction(tx: MemoryTransaction): RunQueue;
  readonly dispatcher: RunDispatcher;
  failDispatch(): void;
}

export function createMemoryRuns(): MemoryRuns {
  const queued: NewJobRun[] = [];
  const dispatched: RunRef[] = [];
  let failing = false;
  return {
    get queued() {
      return [...queued];
    },
    get dispatched() {
      return [...dispatched];
    },
    inTransaction(tx) {
      return {
        async enqueue(runs) {
          tx.onCommit(() => queued.push(...runs));
          return runs.map((run) => ({ workspaceId: run.workspaceId, runId: crypto.randomUUID() }));
        },
      };
    },
    dispatcher: {
      async dispatch(refs) {
        if (failing) throw new Error("dispatcher unavailable");
        dispatched.push(...refs);
      },
    },
    failDispatch() {
      failing = true;
    },
  };
}
