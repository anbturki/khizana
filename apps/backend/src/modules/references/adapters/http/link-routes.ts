import { toListEnvelope } from "@anbase/db";
import { HOST_LIMITS, type HostLimits, LINK_DIRECTIONS } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { linkKindParam as linkKind } from "../../../shared/http/link-kind-param";
import { refParam } from "../../../shared/http/ref-param";
import { cursorParam, queryList } from "../../../shared/http/request-input";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { ReferenceUseCases } from "../../core/use-cases";

const HTTP_CREATED = 201;
const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const LINK_ID_MAX_CHARS = 64;
const KIND_FILTER_MAX_VALUES = 20;

function schemas(limits: HostLimits) {
  return {
    createLink: z.object({ from: refParam, to: refParam, kind: linkKind }),
    listLinks: z.object({
      anchor: refParam,
      direction: z.enum(LINK_DIRECTIONS),
      kind: queryList(linkKind, KIND_FILTER_MAX_VALUES).optional(),
      cursor: cursorParam.optional(),
      limit: z.coerce.number().int().min(1).max(limits.linksMaxPageSize).optional(),
    }),
    resolve: z.object({ refs: z.array(refParam).min(1).max(limits.refsPerResolveBatch) }),
    match: z.object({ input: z.string().max(limits.matchInputChars) }),
    linkParams: workspaceParams.extend({ linkId: z.string().min(1).max(LINK_ID_MAX_CHARS) }),
  };
}

export interface LinkRoutesDeps {
  readonly references: ReferenceUseCases;
  readonly caller: CallerPluginOptions;
  readonly limits?: HostLimits;
}

export function linkRoutes(deps: LinkRoutesDeps) {
  const { references } = deps;
  const parse = schemas(deps.limits ?? HOST_LIMITS);

  return new Elysia({ prefix: "/api/workspaces/:workspaceId" })
    .use(callerPlugin(deps.caller))
    .post(
      "/links",
      async ({ caller, params: { workspaceId }, body, set }) => {
        const created = await references.createLink(inWorkspace(caller, workspaceId), body);
        set.status = created.created ? HTTP_CREATED : HTTP_OK;
        return created.link;
      },
      { params: workspaceParams, body: parse.createLink },
    )
    .get(
      "/links",
      async ({ caller, params: { workspaceId }, query: { kind, ...query } }) => {
        const ctx = inWorkspace(caller, workspaceId);
        const page = await references.listLinks(ctx, { ...query, kinds: kind });
        return toListEnvelope({ ...page, items: [...page.items] });
      },
      { params: workspaceParams, query: parse.listLinks },
    )
    .delete(
      "/links/:linkId",
      async ({ caller, params: { workspaceId, linkId }, set }) => {
        await references.deleteLink(inWorkspace(caller, workspaceId), { linkId });
        set.status = HTTP_NO_CONTENT;
      },
      { params: parse.linkParams },
    )
    .post(
      "/refs/resolve",
      async ({ caller, params: { workspaceId }, body }) => ({
        data: await references.resolveRefs(inWorkspace(caller, workspaceId), body),
      }),
      { params: workspaceParams, body: parse.resolve },
    )
    .post(
      "/refs/match",
      async ({ caller, params: { workspaceId }, body }) => ({
        ref: await references.matchReference(inWorkspace(caller, workspaceId), body),
      }),
      { params: workspaceParams, body: parse.match },
    );
}
