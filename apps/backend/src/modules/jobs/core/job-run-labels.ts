import type { ErrorCode } from "@anbase/errors";
import {
  type JobRunHandler,
  type JobRunStatus,
  type JobRunTrigger,
  PLATFORM_APP,
  PLATFORM_JOBS,
  type PlatformJob,
} from "@khizana/shared/host";
import {
  BACKUP_RUN,
  BACKUP_RUN_CODES,
  BACKUPS_NOT_SET_UP,
} from "../../backup/application/backup-rules";
import { PURGE_SKIP_CODES } from "../../files/core/file-maintenance";
import { FILES_PURGE } from "../../files/core/file-store";
import {
  HANDLER_REJECT_REASONS,
  HANDLER_SKIP_REASONS,
  type HandlerRejectReason,
  type HandlerSkipReason,
} from "../../mini-apps/core/handler-use-cases";
import { DELIVERY_CODES, NOTIFY_DELIVER } from "../../notify/core/delivery";
import { APP_RUN_HANDLER, RUN_ERROR_CODES } from "./job-rules";
import type { JobRunView } from "./use-case-types";

export const JOB_RUN_KINDS = ["job", "event_delivery", "system_task"] as const;
export type JobRunKind = (typeof JOB_RUN_KINDS)[number];

export const JOB_RUN_CAUSES = ["schedule", "event", "system"] as const;
export type JobRunCause = (typeof JOB_RUN_CAUSES)[number];

export const RUN_REASON_CODES = [
  "gave_up",
  "stopped_responding",
  "event_gone",
  "member_left",
  "member_cannot_edit",
  "app_unavailable",
  "no_longer_offered",
  "audience_mismatch",
  "invalid_input",
  "notification_gone",
  "notifications_off",
  "no_address",
  "not_delivered",
  "file_already_removed",
  "file_kept",
  "backups_not_set_up",
  "backup_target_failed",
  "not_found",
  "not_allowed",
  "conflict",
  "busy",
  "service_unavailable",
  "failed",
  "other",
] as const;
export type RunReasonCode = (typeof RUN_REASON_CODES)[number];

export interface RunReason {
  readonly code: RunReasonCode;
  readonly message: string;
}

/** A run as an owner or an agent reads it: product words only, never the host's own names. */
export interface JobRunItem {
  readonly id: string;
  /** Null for Khizana's own upkeep, which belongs to no app. */
  readonly app: string | null;
  readonly kind: JobRunKind;
  readonly name: string;
  readonly cause: JobRunCause;
  readonly status: JobRunStatus;
  readonly attempts: number;
  readonly reason: RunReason | null;
  readonly dueAt: Date;
  readonly finishedAt: Date | null;
  readonly createdAt: Date;
}

const KIND_OF: Record<JobRunHandler, JobRunKind> = {
  [APP_RUN_HANDLER.job]: "job",
  [APP_RUN_HANDLER.subscriber]: "event_delivery",
  [PLATFORM_APP]: "system_task",
};

const CAUSE_OF: Record<JobRunTrigger, JobRunCause> = {
  schedule: "schedule",
  event: "event",
  host: "system",
};

const SYSTEM_TASK_NAMES: Record<PlatformJob, string> = {
  [NOTIFY_DELIVER]: "Notification delivery",
  [FILES_PURGE]: "File clean-up",
  [BACKUP_RUN]: "Backup",
};
const UNNAMED_SYSTEM_TASK = "Upkeep";

const REASON_MESSAGES: Record<RunReasonCode, string> = {
  gave_up: "It kept failing, so it stopped after its last retry.",
  stopped_responding: "It stopped responding and was given up on.",
  event_gone: "The event it was for no longer exists.",
  member_left: "The member it acts for is no longer in the workspace.",
  member_cannot_edit: "The member it acts for can no longer make changes.",
  app_unavailable: "The app is not installed or is turned off.",
  no_longer_offered: "The app no longer does this.",
  audience_mismatch:
    "The app that would receive it is open to more people than the app that sent it.",
  invalid_input: "What it was asked to do was not valid.",
  notification_gone: "The notification no longer exists.",
  notifications_off: "The recipient turned this kind of notification off.",
  no_address: "The recipient has nowhere to receive this kind of notification.",
  not_delivered: "The message could not be delivered.",
  file_already_removed: "The file was already removed.",
  file_kept: "The file is in use again, so it was kept.",
  backups_not_set_up: BACKUPS_NOT_SET_UP,
  backup_target_failed: "At least one backup destination could not be written.",
  not_found: "Something it needed no longer exists.",
  not_allowed: "It was not allowed to do this.",
  conflict: "It clashed with another change made at the same time.",
  busy: "It was asked to slow down.",
  service_unavailable: "A service it depends on was unavailable.",
  failed: "Something went wrong.",
  other: "No more detail is available.",
};

type RunErrorCode = (typeof RUN_ERROR_CODES)[keyof typeof RUN_ERROR_CODES];
type DeliveryCode = (typeof DELIVERY_CODES)[keyof typeof DELIVERY_CODES];
type PurgeSkipCode = (typeof PURGE_SKIP_CODES)[keyof typeof PURGE_SKIP_CODES];
type BackupRunCode = (typeof BACKUP_RUN_CODES)[keyof typeof BACKUP_RUN_CODES];
type StoredRunCode =
  | RunErrorCode
  | HandlerSkipReason
  | HandlerRejectReason
  | DeliveryCode
  | PurgeSkipCode
  | BackupRunCode
  | ErrorCode;

const ERROR_CODE_REASONS: Record<ErrorCode, RunReasonCode> = {
  bad_request: "invalid_input",
  unauthenticated: "not_allowed",
  payment_required: "not_allowed",
  forbidden: "not_allowed",
  not_found: "not_found",
  method_not_allowed: "failed",
  conflict: "conflict",
  content_too_large: "invalid_input",
  unsupported_media_type: "invalid_input",
  unprocessable: "invalid_input",
  rate_limited: "busy",
  provider_failure: "service_unavailable",
  not_implemented: "failed",
  internal: "failed",
};

// Every code a run can be stored with; a new one fails the typecheck until it has a label here.
const REASON_OF_STORED_CODE = {
  ...ERROR_CODE_REASONS,
  [RUN_ERROR_CODES.retriesExhausted]: "gave_up",
  [RUN_ERROR_CODES.lost]: "stopped_responding",
  [RUN_ERROR_CODES.eventMissing]: "event_gone",
  [HANDLER_SKIP_REASONS.memberLeft]: "member_left",
  [HANDLER_SKIP_REASONS.roleTooLow]: "member_cannot_edit",
  [HANDLER_SKIP_REASONS.appUnavailable]: "app_unavailable",
  [HANDLER_SKIP_REASONS.handlerMissing]: "no_longer_offered",
  [HANDLER_SKIP_REASONS.audienceWider]: "audience_mismatch",
  [HANDLER_REJECT_REASONS.invalidInput]: "invalid_input",
  [DELIVERY_CODES.invalidInput]: "invalid_input",
  [DELIVERY_CODES.notificationMissing]: "notification_gone",
  [DELIVERY_CODES.appUnavailable]: "app_unavailable",
  [DELIVERY_CODES.notMember]: "member_left",
  [DELIVERY_CODES.channelOff]: "notifications_off",
  [DELIVERY_CODES.noAddress]: "no_address",
  [DELIVERY_CODES.rejected]: "not_delivered",
  [PURGE_SKIP_CODES.missing]: "file_already_removed",
  [PURGE_SKIP_CODES.live]: "file_kept",
  [BACKUP_RUN_CODES.notConfigured]: "backups_not_set_up",
  [BACKUP_RUN_CODES.ownerMissing]: "member_left",
  [BACKUP_RUN_CODES.targetFailed]: "backup_target_failed",
  [BACKUP_RUN_CODES.invalidInput]: "invalid_input",
} as const satisfies Record<StoredRunCode, RunReasonCode>;

const STORED_CODES: ReadonlyMap<string, RunReasonCode> = new Map(
  Object.entries(REASON_OF_STORED_CODE),
);

// A code no table knows, such as one an older build stored, reads as `other`, never as itself.
export function runReasonOf(storedCode: string): RunReason {
  const code = STORED_CODES.get(storedCode) ?? "other";
  return { code, message: REASON_MESSAGES[code] };
}

function nameOf(run: JobRunView): string {
  if (run.handlerKind !== PLATFORM_APP) return run.handler;
  const task = PLATFORM_JOBS.find((job) => job === run.handler);
  return task === undefined ? UNNAMED_SYSTEM_TASK : SYSTEM_TASK_NAMES[task];
}

export function toJobRunItem(run: JobRunView): JobRunItem {
  const isSystemTask = run.handlerKind === PLATFORM_APP;
  return {
    id: run.id,
    app: isSystemTask ? null : run.app,
    kind: KIND_OF[run.handlerKind],
    name: nameOf(run),
    cause: CAUSE_OF[run.triggerKind],
    status: run.status,
    attempts: run.attempts,
    reason: run.lastErrorCode === null ? null : runReasonOf(run.lastErrorCode),
    dueAt: run.dueAt,
    finishedAt: run.finishedAt,
    createdAt: run.createdAt,
  };
}
