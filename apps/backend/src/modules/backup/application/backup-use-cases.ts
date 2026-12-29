import type { KeysetCursorCodec, KeysetPage } from "@anbase/db";
import { ConflictError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import { PLATFORM_APP } from "@khizana/shared/host";
import { BACKUP_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { changed, runAudited } from "../../audit/core/run-audited";
import { JOB_RUN_TARGET_KIND } from "../../jobs/core/job-rules";
import type { Recurrence } from "../../jobs/core/recurrence";
import type { RunDispatcher, RunRef } from "../../jobs/core/use-case-types";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import { utcDate } from "./backup-retention";
import {
  BACKUP_OWNER,
  BACKUP_TRIGGER_PREFIXES,
  BACKUPS_NOT_SET_UP,
  backupRun,
} from "./backup-rules";
import type { BackupSnapshotRow, BackupTxScope, BackupWorkspaces } from "./backup-store";
import type { BackupTarget } from "./backup-target";

export interface BackupUseCaseDeps {
  readonly targets: readonly BackupTarget[];
  readonly cron: string;
  readonly recurrence: Pick<Recurrence, "next">;
  readonly membership: MembershipPort;
  readonly workspaces: Pick<BackupWorkspaces, "listIds">;
  readonly snapshots: BackupTxScope["snapshots"];
  readonly uow: UnitOfWork<BackupTxScope>;
  readonly failureSink: AuditPort;
  readonly dispatcher: RunDispatcher;
  readonly cursors: Pick<KeysetCursorCodec, "decode">;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly limits: {
    readonly pageSize: number;
    readonly maxPageSize: number;
    readonly scan: number;
  };
}

export interface BackupListQuery {
  readonly cursor?: string;
  readonly limit?: number;
}

export interface BackupView {
  readonly id: string;
  readonly runId: string;
  readonly date: string;
  readonly target: BackupSnapshotRow["target"];
  readonly status: BackupSnapshotRow["status"];
  readonly objectCount: number;
  readonly byteCount: number;
  readonly location: string | null;
  readonly errorCode: string | null;
  readonly createdAt: Date;
}

// A tick that runs late, after a deploy or an outage, still starts the day's backup.
const CATCH_UP_MS = 15 * 60_000;

function toView(row: BackupSnapshotRow): BackupView {
  return {
    id: row.id,
    runId: row.runId,
    date: row.snapshotDate,
    target: row.target,
    status: row.status,
    objectCount: row.objectCount,
    byteCount: row.byteCount,
    location: row.location,
    errorCode: row.errorCode,
    createdAt: row.createdAt,
  };
}

/** Asking for a backup, listing them, and the schedule that starts the daily runs. */
export function createBackupUseCases(deps: BackupUseCaseDeps) {
  const { clock, logger, limits } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock };

  async function dispatch(refs: readonly RunRef[]): Promise<void> {
    if (!refs.length) return;
    try {
      await deps.dispatcher.dispatch(refs);
    } catch (error) {
      // Committed runs stay pending, and the tick dispatches them again.
      logger.warn({ err: error, runs: refs.length }, "backup dispatch failed");
    }
  }

  /** Owners only: queues a backup of this workspace now. */
  async function requestBackup(ctx: CallContext): Promise<{ readonly runId: string }> {
    const member = await requireMember(deps.membership, ctx, BACKUP_OWNER);
    if (!deps.targets.length) throw new ConflictError(BACKUPS_NOT_SET_UP);
    const now = clock();
    const input = { date: utcDate(now), requestedBy: member.userId };
    const triggerId = `${BACKUP_TRIGGER_PREFIXES.request}${ctx.requestId}`;
    const ref = await runAudited(auditDeps, ctx, {
      action: BACKUP_AUDIT_ACTIONS.requested,
      app: PLATFORM_APP,
      target: null,
      run: async (scope) => {
        const [queued] = await scope.runs.enqueue([
          backupRun(ctx.workspaceId, triggerId, now, input),
        ]);
        if (queued === undefined) throw new ConflictError("This backup was already requested.");
        return changed(queued, {
          target: { kind: JOB_RUN_TARGET_KIND, id: queued.runId },
          summary: { date: input.date },
        });
      },
    });
    await dispatch([ref]);
    return { runId: ref.runId };
  }

  /** Owners only, newest first. */
  async function listBackups(
    ctx: CallContext,
    query: BackupListQuery,
  ): Promise<KeysetPage<BackupView>> {
    await requireMember(deps.membership, ctx, BACKUP_OWNER);
    const requested = Math.trunc(query.limit ?? limits.pageSize);
    const page = await deps.snapshots.list({
      workspaceId: ctx.workspaceId,
      cursor: query.cursor === undefined ? null : deps.cursors.decode(query.cursor, String),
      limit: Math.min(Math.max(requested, 1), limits.maxPageSize),
    });
    return { ...page, items: page.items.map(toView) };
  }

  async function enqueueAfter(afterId: string | null, slot: Date, date: string): Promise<void> {
    const ids = await deps.workspaces.listIds(afterId, limits.scan);
    const triggerId = `${BACKUP_TRIGGER_PREFIXES.schedule}${slot.toISOString()}`;
    const runs = ids.map((id) => backupRun(id, triggerId, slot, { date, requestedBy: null }));
    const refs = await deps.uow.run((scope) => scope.runs.enqueue(runs));
    await dispatch(refs);
    const last = ids.at(-1);
    if (last !== undefined && ids.length === limits.scan) await enqueueAfter(last, slot, date);
  }

  /**
   * A tick sweep: once the cron's slot has passed, queues one run per workspace for it. Runs are
   * unique per workspace and slot, so the ticks inside the catch-up window queue nothing new.
   */
  async function scheduleDue(now: Date): Promise<void> {
    if (!deps.targets.length) return;
    const slot = deps.recurrence.next(deps.cron, new Date(now.getTime() - CATCH_UP_MS));
    if (slot === null || slot > now) return;
    await enqueueAfter(null, slot, utcDate(slot));
  }

  return { requestBackup, listBackups, scheduleDue };
}

export type BackupUseCases = ReturnType<typeof createBackupUseCases>;
