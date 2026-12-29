import {
  ACTIVATION_POLICIES,
  EFFECTIVE_STATUSES,
  HOST_PERMISSIONS,
  MEMBER_CHOICES,
  MINI_APP_ACCENTS,
  MINI_APP_AUDIENCES,
  MINI_APP_PURGE_GRACE_DAYS,
  MINI_APP_SENSITIVITIES,
  OPERATION_ACCESS,
  PLATFORM_APP,
} from "@khizana/shared/host";
import { z } from "zod";
import type { InstallationUseCases } from "../../../mini-apps/core/installation-use-cases";
import { LIFECYCLE_COMMANDS } from "../../../mini-apps/core/lifecycle";
import type { CatalogEntry, InstallationView } from "../../../mini-apps/core/views";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { PLATFORM_TOOL_NAMES } from "./platform-tools";
import { ANY_MEMBER, appIdParam, confirmParam, OWNERS_ONLY } from "./tool-params";

export const INSTALLATION_TOOL_NAMES = {
  catalog: "platform_list_app_catalog",
  install: "platform_install_app",
  configure: "platform_configure_app",
  changeStatus: "platform_change_app_status",
  changePermissions: "platform_change_app_permissions",
  setVisibility: "platform_set_app_visibility",
  deleteData: "platform_delete_app_data",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;
const [, ENABLE, DISABLE, UNINSTALL, PURGE, CANCEL_PURGE] = LIFECYCLE_COMMANDS;
export const APP_STATUS_ACTIONS = [ENABLE, DISABLE, UNINSTALL] as const;
type AppStatusAction = (typeof APP_STATUS_ACTIONS)[number];
export const DATA_ACTIONS = [PURGE, CANCEL_PURGE] as const;
type DataAction = (typeof DATA_ACTIONS)[number];
export const PERMISSION_ACTIONS = ["grant", "revoke"] as const;
type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

type ToolUseCases = Pick<
  InstallationUseCases,
  | "listCatalog"
  | "install"
  | "configure"
  | "enable"
  | "disable"
  | "uninstall"
  | "grantPermissions"
  | "revokePermissions"
  | "setMemberChoice"
  | "schedulePurge"
  | "cancelPurge"
>;

export interface InstallationToolDeps {
  readonly installations: ToolUseCases;
}

const permissionList = z.array(z.enum(HOST_PERMISSIONS)).max(HOST_PERMISSIONS.length);
const settingsParam = z
  .record(z.string(), z.unknown())
  .describe("The app's own settings; checked against what the app accepts.");

const accent = z.enum(MINI_APP_ACCENTS);

const installationView = z.object({
  app: z.string(),
  name: z.string(),
  accent,
  status: z.enum(EFFECTIVE_STATUSES),
  audience: z.enum(MINI_APP_AUDIENCES),
  activationPolicy: z.enum(ACTIVATION_POLICIES),
  settings: z.record(z.string(), z.unknown()).nullable().describe("Shown to owners only."),
  grantedPermissions: z.array(z.enum(HOST_PERMISSIONS)),
  missingPermissions: z
    .array(z.enum(HOST_PERMISSIONS))
    .describe("Required permissions not granted yet; the app stays off until they are."),
  installedVersion: z.string(),
  availableVersion: z.string(),
  memberChoice: z.enum(MEMBER_CHOICES).nullable(),
  accessible: z.boolean(),
  shown: z.boolean(),
  statusChangedAt: z.string(),
  purgeAfter: z
    .string()
    .nullable()
    .describe("When the app's data will be deleted; null when no deletion is pending."),
});

const OWNER_NOTE = "Workspace owners only.";

function viewResult(view: InstallationView) {
  const output = {
    ...view,
    grantedPermissions: [...view.grantedPermissions],
    missingPermissions: [...view.missingPermissions],
  };
  return { output, refs: [] };
}

function toCatalogItem(entry: CatalogEntry) {
  const { required, optional } = entry.permissions;
  return {
    ...entry,
    permissions: { required: [...required], optional: [...optional] },
    tools: [...entry.tools],
  };
}

function catalog(deps: InstallationToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: INSTALLATION_TOOL_NAMES.catalog,
      title: "Apps you can install",
      description:
        "Lists every app this Khizana offers, installed or not, with what each one does and the " +
        "permissions it asks for. Use it when the user wants a new app or asks what is " +
        `available; to see what is already installed, use ${PLATFORM_TOOL_NAMES.listMiniApps}.`,
      access: READ,
      destructive: false,
      idempotent: true,
      input: z.object({}).strict(),
      output: z.object({
        items: z.array(
          z.object({
            app: z.string(),
            name: z.string(),
            shortName: z.string(),
            description: z.string(),
            icon: z.string(),
            accent,
            version: z.string(),
            sensitivity: z.enum(MINI_APP_SENSITIVITIES),
            permissions: z.object({
              required: z.array(z.enum(HOST_PERMISSIONS)),
              optional: z.array(z.enum(HOST_PERMISSIONS)),
            }),
            tools: z.array(
              z.object({
                name: z.string(),
                title: z.string(),
                access: z.enum(["read", "write"]),
                destructive: z.boolean(),
              }),
            ),
          }),
        ),
      }),
    },
    async () => {
      const items = deps.installations.listCatalog().map(toCatalogItem);
      return { output: { items }, refs: [] };
    },
  );
}

function install(deps: InstallationToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: INSTALLATION_TOOL_NAMES.install,
      title: "Install an app",
      description:
        "Installs an app from the catalog in this workspace, or reinstalls an uninstalled one, " +
        "and grants it the permissions in grant, which must cover every required one. Use it " +
        `only when the user asks to add an app, after showing them its permissions. ${OWNER_NOTE} ` +
        "Needs confirm: true.",
      access: WRITE,
      minRole: OWNERS_ONLY,
      destructive: true,
      idempotent: false,
      input: z
        .object({
          app: appIdParam.describe("The app's id from the catalog."),
          audience: z.enum(MINI_APP_AUDIENCES).describe("Who may open it."),
          activationPolicy: z
            .enum(ACTIVATION_POLICIES)
            .describe("Whether members choose to show it, see it by default, or cannot hide it."),
          settings: settingsParam.optional(),
          grant: permissionList.describe("The permissions the user agreed to give it."),
          confirm: confirmParam,
        })
        .strict(),
      output: installationView,
    },
    async (ctx, input) =>
      viewResult(
        await deps.installations.install(ctx.call, {
          app: input.app,
          audience: input.audience,
          activationPolicy: input.activationPolicy,
          settings: input.settings,
          grant: input.grant,
        }),
      ),
  );
}

function configure(deps: InstallationToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: INSTALLATION_TOOL_NAMES.configure,
      title: "Change an app's setup",
      description:
        "Changes who may open an installed app, whether members can hide it, or its settings; " +
        "fields left out keep their value. Use it when the user asks to share an app with " +
        `everyone, keep it to owners, or change how it works. ${OWNER_NOTE} Needs confirm: true.`,
      access: WRITE,
      minRole: OWNERS_ONLY,
      destructive: true,
      idempotent: true,
      input: z
        .object({
          app: appIdParam,
          audience: z.enum(MINI_APP_AUDIENCES).optional(),
          activationPolicy: z.enum(ACTIVATION_POLICIES).optional(),
          settings: settingsParam.optional(),
          confirm: confirmParam,
        })
        .strict(),
      output: installationView,
    },
    async (ctx, input) =>
      viewResult(
        await deps.installations.configure(ctx.call, {
          app: input.app,
          audience: input.audience,
          activationPolicy: input.activationPolicy,
          settings: input.settings,
        }),
      ),
  );
}

function changeStatus(deps: InstallationToolDeps): McpTool {
  const { installations } = deps;
  const commands: Record<AppStatusAction, ToolUseCases["enable"]> = {
    enable: installations.enable,
    disable: installations.disable,
    uninstall: installations.uninstall,
  };
  return defineTool(
    PLATFORM_APP,
    {
      name: INSTALLATION_TOOL_NAMES.changeStatus,
      title: "Turn an app on or off",
      description:
        "Disables an installed app for everyone (its data stays, its tools go away), enables it " +
        "again, or uninstalls it. Use it when the user asks to turn an app off, back on, or " +
        `remove it; to hide an app only for the user, use ${INSTALLATION_TOOL_NAMES.setVisibility}. ` +
        `${OWNER_NOTE} Needs confirm: true.`,
      access: WRITE,
      minRole: OWNERS_ONLY,
      destructive: true,
      idempotent: true,
      input: z
        .object({ app: appIdParam, action: z.enum(APP_STATUS_ACTIONS), confirm: confirmParam })
        .strict(),
      output: installationView,
    },
    async (ctx, input) => viewResult(await commands[input.action](ctx.call, { app: input.app })),
  );
}

function changePermissions(deps: InstallationToolDeps): McpTool {
  const { installations } = deps;
  const commands: Record<PermissionAction, ToolUseCases["grantPermissions"]> = {
    grant: installations.grantPermissions,
    revoke: installations.revokePermissions,
  };
  return defineTool(
    PLATFORM_APP,
    {
      name: INSTALLATION_TOOL_NAMES.changePermissions,
      title: "Change an app's permissions",
      description:
        "Grants an installed app more of the permissions it asks for, or revokes optional ones. " +
        "Use it when an app is waiting for consent after an update, or the user asks to give or " +
        `take away a permission; required ones cannot be revoked. ${OWNER_NOTE} Needs confirm: true.`,
      access: WRITE,
      minRole: OWNERS_ONLY,
      destructive: true,
      idempotent: true,
      input: z
        .object({
          app: appIdParam,
          action: z.enum(PERMISSION_ACTIONS),
          permissions: permissionList.min(1),
          confirm: confirmParam,
        })
        .strict(),
      output: installationView,
    },
    async (ctx, input) => {
      const change = { app: input.app, permissions: input.permissions };
      return viewResult(await commands[input.action](ctx.call, change));
    },
  );
}

function setVisibility(deps: InstallationToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: INSTALLATION_TOOL_NAMES.setVisibility,
      title: "Show or hide an app",
      description:
        "Shows or hides an app in the user's own menu and tool list; it changes nothing for " +
        "other members and never what the user may open. Use it when the user asks to hide an " +
        "app they do not use, or bring one back. An app the workspace requires cannot be hidden.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: true,
      input: z.object({ app: appIdParam, choice: z.enum(MEMBER_CHOICES) }).strict(),
      output: installationView,
    },
    async (ctx, input) =>
      viewResult(
        await deps.installations.setMemberChoice(ctx.call, {
          app: input.app,
          choice: input.choice,
        }),
      ),
  );
}

function deleteData(deps: InstallationToolDeps): McpTool {
  const { installations } = deps;
  const commands: Record<DataAction, ToolUseCases["cancelPurge"]> = {
    purge: (ctx, input) => installations.schedulePurge(ctx, { ...input, confirm: true }),
    cancel_purge: installations.cancelPurge,
  };
  return defineTool(
    PLATFORM_APP,
    {
      name: INSTALLATION_TOOL_NAMES.deleteData,
      title: "Delete an uninstalled app's data",
      description:
        `Deletes everything an uninstalled app kept in this workspace, ${MINI_APP_PURGE_GRACE_DAYS} ` +
        "days from now; cancel_purge keeps the data while that time has not passed. The app must " +
        `be uninstalled first (${INSTALLATION_TOOL_NAMES.changeStatus}). Use it only when the ` +
        "user asks to delete an app's data for good, after telling them what will be lost. " +
        `${OWNER_NOTE} Needs confirm: true.`,
      access: WRITE,
      minRole: OWNERS_ONLY,
      destructive: true,
      idempotent: true,
      input: z
        .object({ app: appIdParam, action: z.enum(DATA_ACTIONS), confirm: confirmParam })
        .strict(),
      output: installationView,
    },
    async (ctx, input) => viewResult(await commands[input.action](ctx.call, { app: input.app })),
  );
}

export function createInstallationTools(deps: InstallationToolDeps): readonly McpTool[] {
  return [
    catalog(deps),
    install(deps),
    configure(deps),
    changeStatus(deps),
    changePermissions(deps),
    setVisibility(deps),
    deleteData(deps),
  ];
}
