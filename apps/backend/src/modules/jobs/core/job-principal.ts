import type { Actor } from "@khizana/host-sdk";
import type { ActorKind, AuditSource } from "@khizana/shared/host";
import type { AuditedCall } from "../../audit/core/run-audited";
import { type CallContext, MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type { JobRunRow } from "./job-store";

const JOB_ACTOR_KIND = "job" satisfies ActorKind;
const SYSTEM_ACTOR_KIND = "system" satisfies ActorKind;
export const JOB_SOURCE = "job" satisfies AuditSource;

/** The host's scheduler, for changes no member asked for, such as keeping recurring jobs in step. */
export const SCHEDULER_ACTOR: Actor = {
  kind: SYSTEM_ACTOR_KIND,
  id: "host.scheduler",
  userId: null,
  label: "Scheduler",
};

/** An app run acts as a real member: the user who scheduled it, published its event or granted the app. */
export function jobActor(run: JobRunRow, userId: string): Actor {
  return {
    kind: JOB_ACTOR_KIND,
    id: `${run.app}:${run.handler}:${run.id}`,
    userId,
    label: `${run.app} ${run.handler}`,
  };
}

export function platformActor(run: JobRunRow): Actor {
  return {
    kind: SYSTEM_ACTOR_KIND,
    id: `${run.app}:${run.handler}:${run.id}`,
    userId: null,
    label: run.handler,
  };
}

/** `eventHops` is set for an event delivery: the delivered event's own hops plus this one. */
export function jobCallContext(run: JobRunRow, userId: string, eventHops?: number): CallContext {
  return {
    actor: jobActor(run, userId),
    workspaceId: run.workspaceId,
    requestId: run.id,
    source: JOB_SOURCE,
    miniAppScope: MINI_APP_SCOPE_ALL,
    eventHops,
  };
}

export function schedulerCall(workspaceId: string, requestId: string): AuditedCall {
  return { actor: SCHEDULER_ACTOR, workspaceId, requestId, source: JOB_SOURCE };
}
