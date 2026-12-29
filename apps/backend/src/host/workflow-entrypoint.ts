/// <reference path="../../.wrangler/types/worker-configuration.d.ts" />

import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { runDurableJob } from "@anbase/durable";
import type { WorkerBindings } from "../lib/bindings";
import { hostDurableJobs } from "../routes/app";
import { inBindingScope } from "./binding-scope";

type Scope = <T>(fn: () => Promise<T>) => Promise<T>;

/** The Workflow behind the HOST_JOBS binding: one instance per job run, and the minute tick. */
export class HostJobs extends WorkflowEntrypoint<WorkerBindings> {
  override async run(event: Readonly<WorkflowEvent<unknown>>, step: WorkflowStep): Promise<void> {
    const scope: Scope = (fn) => inBindingScope(this.env, this.ctx, fn);
    // A step callback may be called back into this isolate outside run()'s async context, so each
    // one opens the binding scope again.
    await scope(() => runDurableJob(hostDurableJobs, event, step, { aroundStep: scope }));
  }
}
