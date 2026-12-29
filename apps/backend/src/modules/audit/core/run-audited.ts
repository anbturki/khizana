import { AppError, NotFoundError, UnauthenticatedError } from "@anbase/errors";
import type { AuditSummary } from "@khizana/host-sdk";
import type { AuditResult } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { AuditEvent, AuditPort, AuditTarget } from "./audit-port";

export const AUDITED_OUTCOMES = { changed: "changed", unchanged: "unchanged" } as const;

export interface ChangeDetail {
  readonly summary?: AuditSummary;
  /** Overrides the work's action, when which change it was is known only inside the transaction. */
  readonly action?: string;
  /** Overrides the work's target, for a target whose id exists only after the change. */
  readonly target?: AuditTarget;
  /** Scopes the row to a workspace the change itself created. */
  readonly workspaceId?: string;
}

/** A call that may have no workspace yet, such as the one creating it. */
export type AuditedCall = Pick<CallContext, "actor" | "source" | "requestId"> & {
  readonly workspaceId: string | null;
};

export type AuditedOutcome<T> =
  | ({ readonly outcome: typeof AUDITED_OUTCOMES.changed; readonly value: T } & ChangeDetail)
  | { readonly outcome: typeof AUDITED_OUTCOMES.unchanged; readonly value: T };

export function changed<T>(value: T, detail: ChangeDetail = {}): AuditedOutcome<T> {
  return { outcome: AUDITED_OUTCOMES.changed, value, ...detail };
}

export function unchanged<T>(value: T): AuditedOutcome<T> {
  return { outcome: AUDITED_OUTCOMES.unchanged, value };
}

export interface AuditedScope {
  /** Joins the unit of work, so the row commits or rolls back with the change. */
  readonly audit: AuditPort;
}

export interface AuditedWork<S, T> {
  readonly action: string;
  readonly app: string;
  readonly target: AuditTarget | null;
  run(scope: S): Promise<AuditedOutcome<T>>;
}

export interface AuditedRunnerDeps<S extends AuditedScope> {
  readonly uow: UnitOfWork<S>;
  /** Written outside the rolled-back transaction. */
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
}

export const AUDIT_RESULT = { success: "success", failure: "failure" } as const satisfies Record<
  AuditResult,
  AuditResult
>;
const EMPTY_SUMMARY: AuditSummary = {};

// NotFound and Unauthenticated leave no row: the caller may not belong to the workspace at all,
// and a row would record probing of ids the caller cannot see.
function isAuditedFailure(error: unknown): error is AppError {
  const unaudited = error instanceof NotFoundError || error instanceof UnauthenticatedError;
  return error instanceof AppError && !unaudited;
}

interface EventFields {
  readonly workspaceId: string | null;
  readonly result: AuditResult;
  readonly reason: string | null;
  readonly target: AuditTarget | null;
  readonly summary: AuditSummary;
}

function buildEvent(
  ctx: AuditedCall,
  work: Pick<AuditedWork<unknown, unknown>, "action" | "app">,
  occurredAt: Date,
  fields: EventFields,
): AuditEvent {
  return {
    actor: ctx.actor,
    action: work.action,
    app: work.app,
    source: ctx.source,
    requestId: ctx.requestId,
    occurredAt,
    ...fields,
  };
}

export async function runAudited<S extends AuditedScope, T>(
  deps: AuditedRunnerDeps<S>,
  ctx: AuditedCall,
  work: AuditedWork<S, T>,
): Promise<T> {
  try {
    return await deps.uow.run(async (scope) => {
      const result = await work.run(scope);
      if (result.outcome === AUDITED_OUTCOMES.unchanged) return result.value;
      const action = result.action ?? work.action;
      const success = buildEvent(ctx, { app: work.app, action }, deps.clock(), {
        workspaceId: result.workspaceId ?? ctx.workspaceId,
        result: AUDIT_RESULT.success,
        reason: null,
        target: result.target ?? work.target,
        summary: result.summary ?? EMPTY_SUMMARY,
      });
      await scope.audit.append(success);
      return result.value;
    });
  } catch (error) {
    if (isAuditedFailure(error)) {
      const failure = buildEvent(ctx, work, deps.clock(), {
        workspaceId: ctx.workspaceId,
        result: AUDIT_RESULT.failure,
        reason: error.code,
        target: work.target,
        summary: EMPTY_SUMMARY,
      });
      await deps.failureSink.append(failure);
    }
    throw error;
  }
}
