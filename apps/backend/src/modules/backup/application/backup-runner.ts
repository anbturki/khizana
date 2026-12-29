import { AppError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import { type BackupTargetKind, PLATFORM_APP } from "@khizana/shared/host";
import { BACKUP_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { AUDIT_RESULT } from "../../audit/core/run-audited";
import type { PlatformRun, RunOutcome } from "../../jobs/core/use-case-types";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import { monthOf } from "./backup-retention";
import {
  BACKUP_OWNER,
  BACKUP_RUN_CODES,
  BACKUP_TARGET_KIND,
  backupCall,
  backupRunInput,
  RUN_SUCCEEDED,
  runFailed,
  runSkipped,
  SNAPSHOT_STATUS,
} from "./backup-rules";
import type {
  BackupSnapshotRepository,
  BackupTxScope,
  BackupWorkspaces,
  NewBackupSnapshot,
} from "./backup-store";
import type { BackupObject, BackupTarget, SnapshotRef, SnapshotWriter } from "./backup-target";
import { emitSnapshot, type SnapshotSources } from "./snapshot-contents";

export interface BackupRunnerDeps {
  readonly targets: readonly BackupTarget[];
  readonly sources: SnapshotSources;
  readonly membership: MembershipPort;
  readonly workspaces: Pick<BackupWorkspaces, "ownerOf">;
  readonly snapshots: Pick<BackupSnapshotRepository, "succeededInMonth">;
  readonly uow: UnitOfWork<BackupTxScope>;
  readonly clock: () => Date;
  readonly logger: Logger;
}

type DayRef = Omit<SnapshotRef, "firstOfMonth">;

interface TargetProgress {
  readonly kind: BackupTargetKind;
  writer: SnapshotWriter | null;
  errorCode: string | null;
  objects: number;
  bytes: number;
}

const UNKNOWN_FAILURE = "internal";

function codeOf(error: unknown): string {
  return error instanceof AppError ? error.code : UNKNOWN_FAILURE;
}

/** Writes one workspace's snapshot to every target; one target failing never stops the others. */
export function createBackupRunner(deps: BackupRunnerDeps) {
  const { logger } = deps;

  function fail(progress: TargetProgress, error: unknown, ref: DayRef): void {
    logger.warn({ err: error, target: progress.kind, runId: ref.runId }, "backup target failed");
    progress.writer = null;
    progress.errorCode = codeOf(error);
  }

  async function open(target: BackupTarget, ref: DayRef): Promise<TargetProgress> {
    const progress: TargetProgress = {
      kind: target.kind,
      writer: null,
      errorCode: null,
      objects: 0,
      bytes: 0,
    };
    const monthTaken = await deps.snapshots.succeededInMonth(
      ref.workspaceId,
      target.kind,
      monthOf(ref.date),
    );
    try {
      progress.writer = await target.open({ ...ref, firstOfMonth: !monthTaken });
    } catch (error) {
      fail(progress, error, ref);
    }
    return progress;
  }

  async function put(progress: TargetProgress, object: BackupObject, ref: DayRef) {
    if (progress.writer === null) return;
    try {
      await progress.writer.put(object);
      progress.objects += 1;
      progress.bytes += object.bytes.byteLength;
    } catch (error) {
      fail(progress, error, ref);
    }
  }

  async function finish(progress: TargetProgress, ref: DayRef): Promise<NewBackupSnapshot> {
    const base = {
      workspaceId: ref.workspaceId,
      runId: ref.runId,
      snapshotDate: ref.date,
      target: progress.kind,
      objectCount: progress.objects,
      byteCount: progress.bytes,
    };
    const failed = { ...base, status: SNAPSHOT_STATUS.failed, location: null };
    if (progress.writer === null) return { ...failed, errorCode: progress.errorCode };
    try {
      return {
        ...base,
        status: SNAPSHOT_STATUS.succeeded,
        location: await progress.writer.finish(),
        errorCode: null,
      };
    } catch (error) {
      fail(progress, error, ref);
      return { ...failed, errorCode: progress.errorCode };
    }
  }

  async function record(ctx: CallContext, ref: DayRef, rows: readonly NewBackupSnapshot[]) {
    const allSucceeded = rows.every((row) => row.status === SNAPSHOT_STATUS.succeeded);
    await deps.uow.run(async (scope) => {
      await scope.snapshots.saveAll(rows);
      await scope.audit.append({
        workspaceId: ref.workspaceId,
        actor: ctx.actor,
        action: BACKUP_AUDIT_ACTIONS.created,
        app: PLATFORM_APP,
        target: { kind: BACKUP_TARGET_KIND, id: ref.runId },
        result: allSucceeded ? AUDIT_RESULT.success : AUDIT_RESULT.failure,
        reason: allSucceeded ? null : BACKUP_RUN_CODES.targetFailed,
        source: ctx.source,
        requestId: ctx.requestId,
        occurredAt: deps.clock(),
        summary: {
          date: ref.date,
          targets: Object.fromEntries(rows.map((row) => [row.target, row.status])),
          objects: Math.max(0, ...rows.map((row) => row.objectCount)),
        },
      });
    });
    return allSucceeded ? RUN_SUCCEEDED : runFailed(BACKUP_RUN_CODES.targetFailed);
  }

  /** The `backup.run` handler; throws only on a transient failure, so the run is retried. */
  async function runBackup(run: PlatformRun): Promise<RunOutcome> {
    const input = backupRunInput.safeParse(run.input);
    if (!input.success) return runFailed(BACKUP_RUN_CODES.invalidInput);
    if (!deps.targets.length) return runSkipped(BACKUP_RUN_CODES.notConfigured);
    const userId = input.data.requestedBy ?? (await deps.workspaces.ownerOf(run.workspaceId));
    if (userId === null) return runSkipped(BACKUP_RUN_CODES.ownerMissing);

    const ctx = backupCall(run, userId);
    await requireMember(deps.membership, ctx, BACKUP_OWNER);
    const ref: DayRef = {
      workspaceId: run.workspaceId,
      date: input.data.date,
      runId: run.runId,
      attempt: run.attempt,
    };
    const progress = await Promise.all(deps.targets.map((target) => open(target, ref)));
    await emitSnapshot(deps.sources, ctx, deps.clock(), async (object) => {
      await Promise.all(progress.map((target) => put(target, object, ref)));
    });
    const rows = await Promise.all(progress.map((target) => finish(target, ref)));
    return record(ctx, ref, rows);
  }

  return { runBackup };
}
