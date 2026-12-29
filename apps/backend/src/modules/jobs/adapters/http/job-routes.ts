import { toListEnvelope } from "@anbase/db";
import { HOST_LIMITS, type HostLimits, JOB_RUN_STATUSES } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { cursorParam } from "../../../shared/http/request-input";
import { workspaceParams } from "../../../shared/http/workspace-params";
import { toJobRunItem } from "../../core/job-run-labels";
import type { JobUseCases } from "../../core/use-case-types";

const APP_ID_MAX_CHARS = 64;

const appFilter = z.string().min(1).max(APP_ID_MAX_CHARS);

function pageLimit(maxPageSize: number) {
  return z.coerce.number().int().min(1).max(maxPageSize);
}

export interface JobRoutesDeps {
  readonly jobs: Pick<JobUseCases, "listSchedules" | "listJobRuns">;
  readonly caller: CallerPluginOptions;
  readonly limits?: HostLimits;
}

export function jobRoutes(deps: JobRoutesDeps) {
  const { jobs } = deps;
  const limits = deps.limits ?? HOST_LIMITS;
  const scheduleQuery = z.object({
    app: appFilter.optional(),
    cursor: cursorParam.optional(),
    limit: pageLimit(limits.schedulesMaxPageSize).optional(),
  });
  const runQuery = z.object({
    app: appFilter.optional(),
    status: z.enum(JOB_RUN_STATUSES).optional(),
    cursor: cursorParam.optional(),
    limit: pageLimit(limits.jobRunsMaxPageSize).optional(),
  });

  return new Elysia({ prefix: "/api/workspaces/:workspaceId" })
    .use(callerPlugin(deps.caller))
    .get(
      "/schedules",
      async ({ caller, params: { workspaceId }, query }) =>
        toListEnvelope(await jobs.listSchedules(inWorkspace(caller, workspaceId), query)),
      { params: workspaceParams, query: scheduleQuery },
    )
    .get(
      "/job_runs",
      async ({ caller, params: { workspaceId }, query }) => {
        const page = await jobs.listJobRuns(inWorkspace(caller, workspaceId), query);
        return toListEnvelope({ ...page, items: page.items.map(toJobRunItem) });
      },
      { params: workspaceParams, query: runQuery },
    );
}
