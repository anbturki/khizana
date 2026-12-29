import {
  ACTIVATION_POLICIES,
  HOST_PERMISSIONS,
  MEMBER_CHOICES,
  MINI_APP_AUDIENCES,
} from "@khizana/shared/host";
import { Elysia } from "elysia";
import { z } from "zod";
import { type CallerPluginOptions, callerPlugin, inWorkspace } from "../../../shared/http/caller";
import { singlePage } from "../../../shared/http/list-envelope";
import { workspaceParams } from "../../../shared/http/workspace-params";
import type { InstallationUseCases } from "../../core/installation-use-cases";

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const APP_ID_MAX_CHARS = 64;

const permissionList = z.array(z.enum(HOST_PERMISSIONS)).max(HOST_PERMISSIONS.length);
const installationParams = workspaceParams.extend({
  appId: z.string().min(1).max(APP_ID_MAX_CHARS),
});

const installBody = z.object({
  audience: z.enum(MINI_APP_AUDIENCES),
  activationPolicy: z.enum(ACTIVATION_POLICIES),
  settings: z.unknown().optional(),
  grant: permissionList,
});

const configureBody = z.object({
  audience: z.enum(MINI_APP_AUDIENCES).optional(),
  activationPolicy: z.enum(ACTIVATION_POLICIES).optional(),
  settings: z.unknown().optional(),
});

const permissionsBody = z.object({ permissions: permissionList.min(1) });
const choiceBody = z.object({ choice: z.enum(MEMBER_CHOICES) });
const purgeBody = z.object({ confirm: z.literal(true) });

export interface InstallationRoutesDeps {
  readonly installations: InstallationUseCases;
  readonly caller: CallerPluginOptions;
}

export function installationRoutes(deps: InstallationRoutesDeps) {
  const { installations } = deps;

  const catalog = new Elysia({ prefix: "/api/apps" })
    .use(callerPlugin(deps.caller))
    .get("", () => singlePage(installations.listCatalog()));

  const workspace = new Elysia({ prefix: "/api/workspaces/:workspaceId/installations" })
    .use(callerPlugin(deps.caller))
    .get(
      "",
      async ({ caller, params: { workspaceId } }) =>
        singlePage(await installations.listInstallations(inWorkspace(caller, workspaceId))),
      { params: workspaceParams },
    )
    .put(
      "/:appId",
      async ({ caller, params: { workspaceId, appId }, body, set }) => {
        const view = await installations.install(inWorkspace(caller, workspaceId), {
          ...body,
          app: appId,
        });
        set.status = HTTP_CREATED;
        return view;
      },
      { params: installationParams, body: installBody },
    )
    .patch(
      "/:appId",
      ({ caller, params: { workspaceId, appId }, body }) =>
        installations.configure(inWorkspace(caller, workspaceId), { ...body, app: appId }),
      { params: installationParams, body: configureBody },
    )
    .post(
      "/:appId/enable",
      ({ caller, params: { workspaceId, appId } }) =>
        installations.enable(inWorkspace(caller, workspaceId), { app: appId }),
      { params: installationParams },
    )
    .post(
      "/:appId/disable",
      ({ caller, params: { workspaceId, appId } }) =>
        installations.disable(inWorkspace(caller, workspaceId), { app: appId }),
      { params: installationParams },
    )
    .post(
      "/:appId/grant",
      ({ caller, params: { workspaceId, appId }, body }) =>
        installations.grantPermissions(inWorkspace(caller, workspaceId), { ...body, app: appId }),
      { params: installationParams, body: permissionsBody },
    )
    .post(
      "/:appId/revoke",
      ({ caller, params: { workspaceId, appId }, body }) =>
        installations.revokePermissions(inWorkspace(caller, workspaceId), { ...body, app: appId }),
      { params: installationParams, body: permissionsBody },
    )
    .delete(
      "/:appId",
      async ({ caller, params: { workspaceId, appId }, set }) => {
        await installations.uninstall(inWorkspace(caller, workspaceId), { app: appId });
        set.status = HTTP_NO_CONTENT;
      },
      { params: installationParams },
    )
    .post(
      "/:appId/purge",
      ({ caller, params: { workspaceId, appId }, body }) =>
        installations.schedulePurge(inWorkspace(caller, workspaceId), { ...body, app: appId }),
      { params: installationParams, body: purgeBody },
    )
    .delete(
      "/:appId/purge",
      ({ caller, params: { workspaceId, appId } }) =>
        installations.cancelPurge(inWorkspace(caller, workspaceId), { app: appId }),
      { params: installationParams },
    )
    .put(
      "/:appId/choice",
      ({ caller, params: { workspaceId, appId }, body }) =>
        installations.setMemberChoice(inWorkspace(caller, workspaceId), { ...body, app: appId }),
      { params: installationParams, body: choiceBody },
    );

  return new Elysia().use(catalog).use(workspace);
}
