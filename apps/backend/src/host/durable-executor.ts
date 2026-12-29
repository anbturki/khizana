import {
  cloudflareWorkflowsExecutor,
  type DurableExecutor,
  type WorkflowBindingLike,
} from "@anbase/durable";
import { WorkerScopeMissingError, workerEnv } from "@anbase/elysia";
import type { WorkerBindings } from "../lib/bindings";

export const WORKFLOW_BINDING = "HOST_JOBS";

export class WorkflowBindingMissingError extends Error {
  constructor() {
    super(`The Worker has no ${WORKFLOW_BINDING} Workflow binding, so it cannot run durable jobs.`);
    this.name = "WorkflowBindingMissingError";
  }
}

function isWorkflowBinding(value: unknown): value is WorkflowBindingLike {
  if (typeof value !== "object" || value === null) return false;
  const hasCreate = "create" in value && typeof value.create === "function";
  return hasCreate && "get" in value && typeof value.get === "function";
}

function currentBindings(): WorkerBindings | null {
  try {
    return workerEnv<WorkerBindings>();
  } catch (error) {
    if (error instanceof WorkerScopeMissingError) return null;
    throw error;
  }
}

/** Inside a Worker call, its Workflow; outside one (Bun, tests), null so the host runs jobs in process. */
export function currentWorkflowExecutor(): DurableExecutor | null {
  const bindings = currentBindings();
  if (bindings === null) return null;
  const workflow = bindings[WORKFLOW_BINDING];
  if (!isWorkflowBinding(workflow)) throw new WorkflowBindingMissingError();
  return cloudflareWorkflowsExecutor({ workflow });
}
