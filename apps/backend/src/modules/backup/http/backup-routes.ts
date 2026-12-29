import { toListEnvelope } from "@anbase/db";
import type { HostLimits } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../shared/http/caller";
import { cursorParam } from "../../shared/http/request-input";
import { workspaceParams } from "../../shared/http/workspace-params";
import type { BackupUseCases } from "../application/backup-use-cases";

const HTTP_ACCEPTED = 202;

export interface BackupRoutesDeps {
  readonly backups: Pick<BackupUseCases, "requestBackup" | "listBackups">;
  readonly caller: CallerPluginOptions;
  readonly limits: Pick<HostLimits, "jobRunsMaxPageSize">;
}

/** Owners ask for a backup now and see the ones taken; the use cases check the role. */
export function backupRoutes(deps: BackupRoutesDeps) {
  const { backups } = deps;
  const listQuery = z.object({
    cursor: cursorParam.optional(),
    limit: z.coerce.number().int().min(1).max(deps.limits.jobRunsMaxPageSize).optional(),
  });

  return new Elysia({ prefix: "/api/workspaces/:workspaceId/backups" })
    .use(callerPlugin(deps.caller))
    .post(
      "",
      async ({ caller, params: { workspaceId }, set }) => {
        const requested = await backups.requestBackup(inWorkspace(caller, workspaceId));
        set.status = HTTP_ACCEPTED;
        return requested;
      },
      { params: workspaceParams },
    )
    .get(
      "",
      async ({ caller, params: { workspaceId }, query }) =>
        toListEnvelope(await backups.listBackups(inWorkspace(caller, workspaceId), query)),
      { params: workspaceParams, query: listQuery },
    );
}
