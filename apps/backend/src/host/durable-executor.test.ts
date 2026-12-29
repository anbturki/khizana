import { describe, expect, test } from "bun:test";
import type { WorkflowBindingLike } from "@anbase/durable";
import { runInWorkerScope, type WorkerExecutionContext } from "@anbase/elysia";
import {
  currentWorkflowExecutor,
  WORKFLOW_BINDING,
  WorkflowBindingMissingError,
} from "./durable-executor";

const ctx: WorkerExecutionContext = { waitUntil: () => {}, passThroughOnException: () => {} };

function recordingWorkflow() {
  const created: string[] = [];
  const workflow: WorkflowBindingLike = {
    async create(options) {
      created.push(options.params.event);
      return {};
    },
    get: async () => ({ sendEvent: async () => {} }),
  };
  return { workflow, created };
}

describe("currentWorkflowExecutor", () => {
  test("outside a Worker call it is null, so jobs run in process", () => {
    expect(currentWorkflowExecutor()).toBeNull();
  });

  test("inside a Worker call it dispatches to the bound Workflow", async () => {
    const { workflow, created } = recordingWorkflow();
    const env = { [WORKFLOW_BINDING]: workflow };
    await runInWorkerScope({ env, ctx }, async () => {
      const executor = currentWorkflowExecutor();
      expect(executor?.kind).toBe("cloudflare_workflows");
      await executor?.dispatch("host.run", { workspaceId: "ws", runId: "run-1" });
    });
    expect(created).toEqual(["host.run"]);
  });

  test("a Worker without the binding refuses instead of running jobs inline", () => {
    runInWorkerScope({ env: { [WORKFLOW_BINDING]: "not a workflow" }, ctx }, () => {
      expect(() => currentWorkflowExecutor()).toThrow(WorkflowBindingMissingError);
    });
  });
});
