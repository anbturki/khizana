import type { Logger } from "@anbase/logger";
import type { Actor } from "@khizana/host-sdk";
import {
  type ActorKind,
  type AuditSource,
  type HostLimits,
  type InstallationStatus,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { MINI_APP_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { AppDataKind, AppDataPurger, AppDataScope } from "../../shared/app-data-purger";
import type { UnitOfWork } from "../../shared/unit-of-work";
import { installationTarget } from "./installation-use-cases";
import type { Installation, InstallationRepository, MiniAppTxScope } from "./repositories";

export interface AppPurgeDeps {
  readonly installations: Pick<InstallationRepository, "listPurgeDue">;
  /** One per kind of data; each removes only the given app's data in the given workspace. */
  readonly purgers: readonly AppDataPurger[];
  readonly uow: UnitOfWork<MiniAppTxScope>;
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly limits: Pick<HostLimits, "appPurgeBatch" | "appPurgesPerTick">;
}

type PurgeCounts = Partial<Record<AppDataKind, number>>;

const MEMBER_CHOICES_COUNT = "member_choices";
const PURGE_PENDING = "purge_pending" satisfies InstallationStatus;
const PURGED = "purged" satisfies InstallationStatus;
const SYSTEM_ACTOR_KIND = "system" satisfies ActorKind;
const JOB_SOURCE = "job" satisfies AuditSource;
const PURGE_ACTOR: Actor = {
  kind: SYSTEM_ACTOR_KIND,
  id: "host.app_purge",
  userId: null,
  label: "App data purge",
};

function purgeCall(installation: Installation, now: Date): AuditedCall {
  return {
    actor: PURGE_ACTOR,
    workspaceId: installation.workspaceId,
    requestId: `purge:${installation.id}:${now.toISOString()}`,
    source: JOB_SOURCE,
  };
}

/**
 * Deletes the data of apps whose purge grace has ended, from the tick. Every batch is its own
 * write, so a failed run leaves the installation pending and the next tick picks up the rest.
 */
export function createAppPurge(deps: AppPurgeDeps) {
  const { purgers, limits, logger } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.clock };

  async function drain(purger: AppDataPurger, scope: AppDataScope, now: Date): Promise<number> {
    let total = 0;
    let removed = 0;
    do {
      removed = await purger.purgeBatch(scope, limits.appPurgeBatch, now);
      total += removed;
    } while (removed > 0);
    return total;
  }

  async function purgeData(scope: AppDataScope, now: Date): Promise<PurgeCounts> {
    const counts: PurgeCounts = {};
    for (const purger of purgers) {
      const removed = await drain(purger, scope, now);
      counts[purger.kind] = (counts[purger.kind] ?? 0) + removed;
    }
    return counts;
  }

  function markPurged(installation: Installation, counts: PurgeCounts, now: Date) {
    const { workspaceId, app } = installation;
    return runAudited(auditDeps, purgeCall(installation, now), {
      action: MINI_APP_AUDIT_ACTIONS.purged,
      app: PLATFORM_APP,
      target: installationTarget(app),
      run: async (scope) => {
        const current = await scope.installations.find(workspaceId, app);
        if (current?.status !== PURGE_PENDING) return unchanged(null);
        const memberChoices = await scope.choices.removeAllForApp(workspaceId, app);
        await scope.installations.update(workspaceId, app, {
          status: PURGED,
          statusChangedAt: now,
          purgeAfter: null,
          purgedAt: now,
          settings: {},
          grantedPermissions: [],
        });
        const removed = { ...counts, [MEMBER_CHOICES_COUNT]: memberChoices };
        return changed(null, { summary: { removed } });
      },
    });
  }

  async function purge(installation: Installation, now: Date): Promise<void> {
    const scope = { workspaceId: installation.workspaceId, app: installation.app };
    const counts = await purgeData(scope, now);
    await markPurged(installation, counts, now);
  }

  /** The one cross-workspace write: one installation failing never holds back the others. */
  async function runDue(now: Date): Promise<void> {
    const due = await deps.installations.listPurgeDue(now, limits.appPurgesPerTick);
    for (const installation of due) {
      try {
        await purge(installation, now);
      } catch (error) {
        const { workspaceId, app } = installation;
        logger.error({ err: error, workspaceId, app }, "app purge failed; the next tick retries");
      }
    }
  }

  return { runDue };
}

export type AppPurge = ReturnType<typeof createAppPurge>;
