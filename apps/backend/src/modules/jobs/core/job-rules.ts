import { AppError, type ErrorCode } from "@anbase/errors";
import type { AppRunHandler, JsonValue, ScheduleView } from "@khizana/host-sdk";
import { SCHEDULE_AUDIT_ACTIONS, type ScheduleAuditAction } from "../../audit/core/audit-actions";
import type { ScheduleRow } from "./job-store";
import type { RunRef } from "./use-case-types";

export const APP_RUN_HANDLER = {
  job: "app_job",
  subscriber: "app_subscriber",
} as const satisfies Record<string, AppRunHandler>;

export const SCHEDULE_TARGET_KIND = "schedule";
export const JOB_RUN_TARGET_KIND = "job_run";

/** Keys under this prefix belong to the host; an app can neither set nor cancel them. */
export const HOST_SCHEDULE_KEY_PREFIX = "host:";
const RECURRING_KEY_PREFIX = `${HOST_SCHEDULE_KEY_PREFIX}recurring:`;
export const SCHEDULE_KEY_MAX_CHARS = 200;

/** For a run that reads what it needs by its trigger id; `job_run.input` is never null. */
export const NO_RUN_INPUT: JsonValue = {};

export const DAY_MS = 86_400_000;

export const RUN_ERROR_CODES = {
  retriesExhausted: "retries_exhausted",
  eventMissing: "event_missing",
  lost: "lost",
} as const;

// Everything else an app or port throws as an AppError is the caller's or the data's fault, and
// retrying it would fail the same way.
const TRANSIENT_ERROR_CODES: ReadonlySet<string> = new Set<ErrorCode>([
  "rate_limited",
  "provider_failure",
]);

/** The error code to record as final, or null when the attempt may succeed if retried. */
export function permanentErrorCode(error: unknown): string | null {
  if (!(error instanceof AppError)) return null;
  return TRANSIENT_ERROR_CODES.has(error.code) ? null : error.code;
}

export function scheduleAction(replaced: boolean): ScheduleAuditAction {
  return replaced ? SCHEDULE_AUDIT_ACTIONS.replaced : SCHEDULE_AUDIT_ACTIONS.created;
}

export function recurringKey(job: string): string {
  return `${RECURRING_KEY_PREFIX}${job}`;
}

export function isHostKey(key: string): boolean {
  return key.startsWith(HOST_SCHEDULE_KEY_PREFIX);
}

export function toScheduleView(row: ScheduleRow): ScheduleView {
  return {
    id: row.id,
    job: row.job,
    key: row.key,
    runAt: row.nextRunAt.toISOString(),
    status: row.status,
  };
}

export function refOf(run: { readonly workspaceId: string; readonly id: string }): RunRef {
  return { workspaceId: run.workspaceId, runId: run.id };
}
