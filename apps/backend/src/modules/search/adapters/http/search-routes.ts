import { HOST_LIMITS, type HostLimits } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { singlePage } from "../../../shared/http/list-envelope";
import { queryList } from "../../../shared/http/request-input";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { SearchUseCases } from "../../core/use-cases";

const FILTER_MAX_CHARS = 128;
const FILTER_MAX_VALUES = 20;
const LIMIT_MAX = 100;

const filterList = queryList(z.string().min(1).max(FILTER_MAX_CHARS), FILTER_MAX_VALUES);
const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

function searchQuery(limits: HostLimits) {
  return z.object({
    q: z.string().max(limits.searchQueryChars).default(""),
    app: filterList.optional(),
    kind: filterList.optional(),
    tag: filterList.optional(),
    updatedAfter: instant.optional(),
    updatedBefore: instant.optional(),
    limit: z.coerce.number().int().min(1).max(LIMIT_MAX).optional(),
  });
}

export interface SearchRoutesDeps {
  readonly search: SearchUseCases;
  readonly caller: CallerPluginOptions;
  readonly limits?: HostLimits;
}

export function searchRoutes(deps: SearchRoutesDeps) {
  const schema = searchQuery(deps.limits ?? HOST_LIMITS);
  return new Elysia({ prefix: "/api/workspaces/:workspaceId" }).use(callerPlugin(deps.caller)).get(
    "/search",
    async ({ caller, params: { workspaceId }, query }) => {
      const hits = await deps.search.searchWorkspace(inWorkspace(caller, workspaceId), {
        text: query.q,
        apps: query.app,
        kinds: query.kind,
        tags: query.tag,
        updatedAfter: query.updatedAfter,
        updatedBefore: query.updatedBefore,
        limit: query.limit,
      });
      return singlePage(hits);
    },
    { params: workspaceParams, query: schema },
  );
}
