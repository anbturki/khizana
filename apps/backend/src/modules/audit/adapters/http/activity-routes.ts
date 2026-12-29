import { toListEnvelope } from "@anbase/db";
import { HOST_LIMITS, type HostLimits } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { cursorParam } from "../../../shared/http/request-input";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { ActivityUseCases } from "../../core/activity-use-cases";

export interface ActivityRoutesDeps {
  readonly activity: ActivityUseCases;
  readonly caller: CallerPluginOptions;
  readonly limits?: HostLimits;
}

export function activityRoutes(deps: ActivityRoutesDeps) {
  const { activity } = deps;
  const limits = deps.limits ?? HOST_LIMITS;
  const activityQuery = z.object({
    cursor: cursorParam.optional(),
    limit: z.coerce.number().int().min(1).max(limits.activityMaxPageSize).optional(),
  });

  return new Elysia({ prefix: "/api/workspaces/:workspaceId" })
    .use(callerPlugin(deps.caller))
    .get(
      "/activity",
      async ({ caller, params: { workspaceId }, query }) =>
        toListEnvelope(await activity.listActivity(inWorkspace(caller, workspaceId), query)),
      { params: workspaceParams, query: activityQuery },
    );
}
