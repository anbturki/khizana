import type { Actor } from "@khizana/host-sdk";
import {
  type ActorKind,
  type BackupSnapshotStatus,
  type FinishedRunStatus,
  type JobRunTrigger,
  PLATFORM_APP,
  type PlatformJob,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { z } from "zod";
import { JOB_SOURCE } from "../../jobs/core/job-principal";
import type { NewPlatformRun, PlatformRun, RunOutcome } from "../../jobs/core/use-case-types";
import { type CallContext, MINI_APP_SCOPE_ALL } from "../../shared/call-context";

export const BACKUP_RUN = "backup.run" satisfies PlatformJob;
export const BACKUP_OWNER = "owner" satisfies WorkspaceRole;
export const BACKUP_TARGET_KIND = "backup";

/** Stored as a run's error code; each has a label in the job-run reasons. */
export const BACKUP_RUN_CODES = {
  notConfigured: "backup.not_configured",
  ownerMissing: "backup.owner_missing",
  targetFailed: "backup.target_failed",
  invalidInput: "backup.invalid_input",
} as const;

export const BACKUPS_NOT_SET_UP = "Backups are not set up on this server.";

export const BACKUP_TRIGGER_PREFIXES = { schedule: "schedule:", request: "request:" } as const;

const HOST_TRIGGER = "host" satisfies JobRunTrigger;
const JOB_ACTOR = "job" satisfies ActorKind;
export const SNAPSHOT_STATUS = {
  succeeded: "succeeded",
  failed: "failed",
} as const satisfies Record<BackupSnapshotStatus, BackupSnapshotStatus>;

const RUN_STATUS = {
  succeeded: "succeeded",
  failed: "failed",
  skipped: "skipped",
} as const satisfies Record<FinishedRunStatus, FinishedRunStatus>;

export const backupRunInput = z.object({
  date: z.iso.date(),
  /** The member who asked for it; null for the schedule, which acts as the workspace's owner. */
  requestedBy: z.string().min(1).nullable(),
});
export type BackupRunInput = z.output<typeof backupRunInput>;

export function backupRun(
  workspaceId: string,
  triggerId: string,
  dueAt: Date,
  input: BackupRunInput,
): NewPlatformRun {
  return {
    workspaceId,
    triggerKind: HOST_TRIGGER,
    triggerId,
    dueAt,
    input,
    handlerKind: PLATFORM_APP,
    handler: BACKUP_RUN,
  };
}

/** A run acts as a real member, so the export use cases check membership and access as usual. */
export function backupCall(run: PlatformRun, userId: string): CallContext {
  const actor: Actor = {
    kind: JOB_ACTOR,
    id: `${PLATFORM_APP}:${BACKUP_RUN}:${run.runId}`,
    userId,
    label: "Backup",
  };
  return {
    actor,
    workspaceId: run.workspaceId,
    requestId: run.runId,
    source: JOB_SOURCE,
    miniAppScope: MINI_APP_SCOPE_ALL,
  };
}

export const RUN_SUCCEEDED: RunOutcome = { status: RUN_STATUS.succeeded, errorCode: null };

export function runFailed(errorCode: string): RunOutcome {
  return { status: RUN_STATUS.failed, errorCode };
}

export function runSkipped(errorCode: string): RunOutcome {
  return { status: RUN_STATUS.skipped, errorCode };
}
