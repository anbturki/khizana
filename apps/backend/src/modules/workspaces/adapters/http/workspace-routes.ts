import { toListEnvelope } from "@anbase/db";
import { HOST_LIMITS, type HostLimits, WORKSPACE_ROLES } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { cursorParam } from "../../../shared/http/request-input";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { DirectoryCredentials } from "../../core/directory-port";
import type { WorkspaceUseCases } from "../../core/workspace-use-cases";

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MEMBER_ID_MAX_CHARS = 64;
const EMAIL_MAX_CHARS = 254;

function schemas(limits: HostLimits) {
  return {
    page: z.object({
      cursor: cursorParam.optional(),
      limit: z.coerce.number().int().min(1).max(limits.directoryMaxPageSize).optional(),
    }),
    create: z.object({ name: z.string().trim().min(1).max(limits.workspaceNameChars) }),
    invite: z.object({
      email: z.email().max(EMAIL_MAX_CHARS),
      role: z.enum(WORKSPACE_ROLES),
    }),
    changeRole: z.object({ role: z.enum(WORKSPACE_ROLES) }),
    memberParams: workspaceParams.extend({
      memberId: z.string().min(1).max(MEMBER_ID_MAX_CHARS),
    }),
  };
}

function credentialsOf(request: Request): DirectoryCredentials {
  return { headers: request.headers };
}

export interface WorkspaceRoutesDeps {
  readonly workspaces: WorkspaceUseCases;
  readonly caller: CallerPluginOptions;
  readonly limits?: HostLimits;
}

export function workspaceRoutes(deps: WorkspaceRoutesDeps) {
  const { workspaces } = deps;
  const parse = schemas(deps.limits ?? HOST_LIMITS);

  return new Elysia({ prefix: "/api/workspaces" })
    .use(callerPlugin(deps.caller))
    .get(
      "",
      async ({ caller, query }) => {
        const page = await workspaces.listMine(caller, query);
        return toListEnvelope({ ...page, items: [...page.items] });
      },
      { query: parse.page },
    )
    .post(
      "",
      async ({ caller, request, body, set }) => {
        const created = await workspaces.create(caller, credentialsOf(request), body);
        set.status = HTTP_CREATED;
        return created;
      },
      { body: parse.create },
    )
    .get(
      "/:workspaceId",
      ({ caller, params: { workspaceId } }) => workspaces.get(inWorkspace(caller, workspaceId)),
      { params: workspaceParams },
    )
    .get(
      "/:workspaceId/members",
      async ({ caller, params: { workspaceId }, query }) => {
        const page = await workspaces.listMembers(inWorkspace(caller, workspaceId), query);
        return toListEnvelope({ ...page, items: [...page.items] });
      },
      { params: workspaceParams, query: parse.page },
    )
    .post(
      "/:workspaceId/invitations",
      async ({ caller, request, params: { workspaceId }, body, set }) => {
        const ctx = inWorkspace(caller, workspaceId);
        const invitation = await workspaces.invite(ctx, credentialsOf(request), body);
        set.status = HTTP_CREATED;
        return invitation;
      },
      { params: workspaceParams, body: parse.invite },
    )
    .patch(
      "/:workspaceId/members/:memberId",
      ({ caller, request, params: { workspaceId, memberId }, body }) =>
        workspaces.changeRole(inWorkspace(caller, workspaceId), credentialsOf(request), {
          memberId,
          role: body.role,
        }),
      { params: parse.memberParams, body: parse.changeRole },
    )
    .delete(
      "/:workspaceId/members/:memberId",
      async ({ caller, request, params: { workspaceId, memberId }, set }) => {
        const ctx = inWorkspace(caller, workspaceId);
        await workspaces.removeMember(ctx, credentialsOf(request), { memberId });
        set.status = HTTP_NO_CONTENT;
      },
      { params: parse.memberParams },
    )
    .post(
      "/:workspaceId/leave",
      async ({ caller, request, params: { workspaceId }, set }) => {
        await workspaces.leave(inWorkspace(caller, workspaceId), credentialsOf(request));
        set.status = HTTP_NO_CONTENT;
      },
      { params: workspaceParams },
    );
}
