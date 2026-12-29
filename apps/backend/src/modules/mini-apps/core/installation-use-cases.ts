import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import type { ManifestPermissions } from "@khizana/host-sdk";
import {
  type ActivationPolicy,
  HOST_PERMISSIONS,
  type HostPermission,
  isRemovedStatus,
  type MemberChoice,
  MINI_APP_PURGE_GRACE_DAYS,
  type MiniAppAudience,
  type MiniAppSettings,
  PLATFORM_APP,
  type WorkspaceRole,
} from "@khizana/shared/host";
import { MINI_APP_AUDIT_ACTIONS, type MiniAppAuditAction } from "../../audit/core/audit-actions";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import { toValidationIssues } from "../../shared/validation-issues";
import type { Membership, MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import { type CallerAppsReader, toCallerApp } from "./caller-apps";
import type { MiniAppCatalog, RegisteredMiniApp } from "./catalog-port";
import { coversRequired, missingRequired } from "./grant";
import { type LifecycleCommand, nextStatus, transition } from "./lifecycle";
import type { Installation, MiniAppTxScope } from "./repositories";
import { type InstallationView, toCatalogEntry, toInstallationView } from "./views";

export interface AppInput {
  readonly app: string;
}

export interface InstallInput extends AppInput {
  readonly audience: MiniAppAudience;
  readonly activationPolicy: ActivationPolicy;
  /** Checked against the app's own settings schema; absent takes its defaults. */
  readonly settings?: unknown;
  /** Must cover every required permission and name only permissions the app asks for. */
  readonly grant: readonly HostPermission[];
}

export interface ConfigureInput extends AppInput {
  readonly audience?: MiniAppAudience;
  readonly activationPolicy?: ActivationPolicy;
  readonly settings?: unknown;
}

export interface PermissionsInput extends AppInput {
  readonly permissions: readonly HostPermission[];
}

export interface PurgeInput extends AppInput {
  /** The owner saw that the app's data will be deleted once the grace period ends. */
  readonly confirm: true;
}

export interface MemberChoiceInput extends AppInput {
  readonly choice: MemberChoice;
}

export interface InstallationUseCaseDeps {
  readonly catalog: MiniAppCatalog;
  readonly membership: MembershipPort;
  readonly callerApps: CallerAppsReader;
  readonly uow: UnitOfWork<MiniAppTxScope>;
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
}

const OWNER: WorkspaceRole = "owner";
const REQUIRED_POLICY = "required" satisfies ActivationPolicy;
const INSTALLED = "installed" satisfies Installation["status"];
const DAY_MS = 86_400_000;
const PURGE_GRACE_MS = MINI_APP_PURGE_GRACE_DAYS * DAY_MS;
const INSTALLATION_TARGET_KIND = "mini_app_installation";
const CONFIGURABLE_FIELDS = ["audience", "activationPolicy", "settings"] as const;
type Configurable = Pick<Installation, (typeof CONFIGURABLE_FIELDS)[number]>;

const CHOICE_ACTIONS = {
  shown: MINI_APP_AUDIT_ACTIONS.shown,
  hidden: MINI_APP_AUDIT_ACTIONS.hidden,
} as const satisfies Record<MemberChoice, MiniAppAuditAction>;

export function installationTarget(app: string): AuditTarget {
  return { kind: INSTALLATION_TARGET_KIND, id: app };
}

function noPurge(): null {
  return null;
}

function graceEnd(now: Date): Date {
  return new Date(now.getTime() + PURGE_GRACE_MS);
}

/** Once the grace period ends the purge may be running, so the data can no longer be kept. */
function refuseStartedPurge(installation: Installation | null, now: Date): void {
  const purgeAfter = installation?.purgeAfter ?? null;
  if (purgeAfter === null || purgeAfter > now) return;
  throw new ConflictError("The app's data is being deleted; try again when it is done.");
}

/** In host order, so two grants holding the same permissions compare equal. */
function ordered(permissions: Iterable<HostPermission>): readonly HostPermission[] {
  const present = new Set(permissions);
  return HOST_PERMISSIONS.filter((permission) => present.has(permission));
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function checkDeclared(
  permissions: ManifestPermissions<HostPermission, HostPermission>,
  requested: readonly HostPermission[],
  path: string,
): void {
  const declared = new Set([...permissions.required, ...permissions.optional]);
  const undeclared = requested.filter((permission) => !declared.has(permission));
  if (!undeclared.length) return;
  const message = `The app does not ask for ${undeclared.join(", ")}.`;
  throw new UnprocessableError([{ path, message }]);
}

function grantSummary(installation: Installation) {
  return {
    grantedPermissions: installation.grantedPermissions,
    grantedForVersion: installation.grantedForVersion,
  };
}

function configurable(installation: Configurable): Configurable {
  return {
    audience: installation.audience,
    activationPolicy: installation.activationPolicy,
    settings: installation.settings,
  };
}

export function createInstallationUseCases(deps: InstallationUseCaseDeps) {
  const { catalog, membership, callerApps, clock } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock };

  function catalogApp(app: string): RegisteredMiniApp {
    const miniApp = catalog.get(app);
    if (miniApp === null) throw new NotFoundError();
    return miniApp;
  }

  function parseSettings(miniApp: RegisteredMiniApp, value: unknown): MiniAppSettings {
    const parsed = miniApp.manifest.settingsSchema.safeParse(value ?? {});
    if (parsed.success) return parsed.data;
    const issues = toValidationIssues(parsed.error).map((issue) => ({
      ...issue,
      path: ["settings", issue.path].filter((part) => part !== "").join("."),
    }));
    throw new UnprocessableError(issues);
  }

  function checkedGrant(miniApp: RegisteredMiniApp, grant: readonly HostPermission[]) {
    const { permissions } = miniApp.manifest;
    checkDeclared(permissions, grant, "grant");
    const missing = missingRequired(grant, permissions.required);
    if (missing.length) {
      const message = `The app needs ${missing.join(", ")}.`;
      throw new UnprocessableError([{ path: "grant", message }]);
    }
    return ordered(grant);
  }

  async function viewOf(
    scope: MiniAppTxScope,
    ctx: CallContext,
    member: Membership,
    miniApp: RegisteredMiniApp,
    installation: Installation,
  ): Promise<InstallationView> {
    const choice = await scope.choices.find(ctx.workspaceId, installation.app, member.userId);
    const callerApp = toCallerApp(ctx, member.role, miniApp, installation, choice);
    return toInstallationView(callerApp, member.role);
  }

  /** A removed app counts as absent: its row is kept only so a reinstall reuses it. */
  async function requireActive(
    scope: MiniAppTxScope,
    ctx: CallContext,
    app: string,
  ): Promise<Installation> {
    const installation = await scope.installations.find(ctx.workspaceId, app);
    const absent = installation === null || isRemovedStatus(installation.status);
    if (absent) throw new NotFoundError();
    return installation;
  }

  async function install(ctx: CallContext, input: InstallInput): Promise<InstallationView> {
    return runAudited(auditDeps, ctx, {
      action: MINI_APP_AUDIT_ACTIONS.installed,
      app: PLATFORM_APP,
      target: installationTarget(input.app),
      run: async (scope) => {
        const member = await requireMember(membership, ctx, OWNER);
        const miniApp = catalogApp(input.app);
        const settings = parseSettings(miniApp, input.settings);
        const grant = checkedGrant(miniApp, input.grant);
        const current = await scope.installations.find(ctx.workspaceId, input.app);
        const status = nextStatus(transition(current?.status ?? null, "install")) ?? INSTALLED;
        const now = clock();
        refuseStartedPurge(current, now);
        const { version } = miniApp.manifest;
        const fields = {
          status,
          audience: input.audience,
          activationPolicy: input.activationPolicy,
          settings,
          grantedPermissions: grant,
          grantedForVersion: version,
          grantedBy: ctx.actor.id,
          grantedAt: now,
          installedVersion: version,
          installedBy: ctx.actor.id,
          statusChangedAt: now,
          purgeAfter: null,
        };
        const row =
          current === null
            ? await scope.installations.insert({
                workspaceId: ctx.workspaceId,
                app: input.app,
                ...fields,
              })
            : await scope.installations.update(ctx.workspaceId, input.app, fields);
        const view = await viewOf(scope, ctx, member, miniApp, row);
        return changed(view, {
          summary: { after: { ...configurable(row), ...grantSummary(row) } },
        });
      },
    });
  }

  /** `purgeAfter` gives the new status's purge time; only `purge_pending` has one. */
  function changeStatus(
    command: LifecycleCommand,
    action: MiniAppAuditAction,
    purgeAfter: (now: Date) => Date | null = noPurge,
  ) {
    return (ctx: CallContext, input: AppInput): Promise<InstallationView> =>
      runAudited(auditDeps, ctx, {
        action,
        app: PLATFORM_APP,
        target: installationTarget(input.app),
        run: async (scope) => {
          const member = await requireMember(membership, ctx, OWNER);
          const miniApp = catalogApp(input.app);
          const current = await scope.installations.find(ctx.workspaceId, input.app);
          if (current === null) throw new NotFoundError();
          const status = nextStatus(transition(current.status, command));
          if (status === null) return unchanged(await viewOf(scope, ctx, member, miniApp, current));

          const now = clock();
          refuseStartedPurge(current, now);
          const row = await scope.installations.update(ctx.workspaceId, input.app, {
            status,
            statusChangedAt: now,
            purgeAfter: purgeAfter(now),
          });
          const view = await viewOf(scope, ctx, member, miniApp, row);
          const after = { status, purgeAfter: view.purgeAfter };
          return changed(view, { summary: { before: { status: current.status }, after } });
        },
      });
  }

  const schedulePurge = changeStatus("purge", MINI_APP_AUDIT_ACTIONS.purgeScheduled, graceEnd);

  /** Only an uninstalled app's data is purged, and only after the grace period. */
  function purge(ctx: CallContext, input: PurgeInput): Promise<InstallationView> {
    return schedulePurge(ctx, { app: input.app });
  }

  async function configure(ctx: CallContext, input: ConfigureInput): Promise<InstallationView> {
    return runAudited(auditDeps, ctx, {
      action: MINI_APP_AUDIT_ACTIONS.configured,
      app: PLATFORM_APP,
      target: installationTarget(input.app),
      run: async (scope) => {
        const member = await requireMember(membership, ctx, OWNER);
        const miniApp = catalogApp(input.app);
        const current = await requireActive(scope, ctx, input.app);
        const next: Configurable = {
          audience: input.audience ?? current.audience,
          activationPolicy: input.activationPolicy ?? current.activationPolicy,
          settings:
            input.settings === undefined
              ? current.settings
              : parseSettings(miniApp, input.settings),
        };
        const fields = CONFIGURABLE_FIELDS.filter(
          (field) => !sameJson(current[field], next[field]),
        );
        if (!fields.length) return unchanged(await viewOf(scope, ctx, member, miniApp, current));

        const before = Object.fromEntries(fields.map((field) => [field, current[field]]));
        const after = Object.fromEntries(fields.map((field) => [field, next[field]]));
        const row = await scope.installations.update(ctx.workspaceId, input.app, next);
        const view = await viewOf(scope, ctx, member, miniApp, row);
        return changed(view, { summary: { before, after } });
      },
    });
  }

  async function grantPermissions(
    ctx: CallContext,
    input: PermissionsInput,
  ): Promise<InstallationView> {
    return runAudited(auditDeps, ctx, {
      action: MINI_APP_AUDIT_ACTIONS.permissionsGranted,
      app: PLATFORM_APP,
      target: installationTarget(input.app),
      run: async (scope) => {
        const member = await requireMember(membership, ctx, OWNER);
        const miniApp = catalogApp(input.app);
        const current = await requireActive(scope, ctx, input.app);
        const { permissions, version } = miniApp.manifest;
        checkDeclared(permissions, input.permissions, "permissions");

        const granted = ordered([...current.grantedPermissions, ...input.permissions]);
        const consented = coversRequired(granted, permissions.required);
        const grantedForVersion = consented ? version : current.grantedForVersion;
        const same =
          sameList(granted, current.grantedPermissions) &&
          grantedForVersion === current.grantedForVersion;
        if (same) return unchanged(await viewOf(scope, ctx, member, miniApp, current));

        const row = await scope.installations.update(ctx.workspaceId, input.app, {
          grantedPermissions: granted,
          grantedForVersion,
          grantedBy: ctx.actor.id,
          grantedAt: clock(),
        });
        const view = await viewOf(scope, ctx, member, miniApp, row);
        return changed(view, {
          summary: { before: grantSummary(current), after: grantSummary(row) },
        });
      },
    });
  }

  async function revokePermissions(
    ctx: CallContext,
    input: PermissionsInput,
  ): Promise<InstallationView> {
    return runAudited(auditDeps, ctx, {
      action: MINI_APP_AUDIT_ACTIONS.permissionsRevoked,
      app: PLATFORM_APP,
      target: installationTarget(input.app),
      run: async (scope) => {
        const member = await requireMember(membership, ctx, OWNER);
        const miniApp = catalogApp(input.app);
        const current = await requireActive(scope, ctx, input.app);
        const { permissions } = miniApp.manifest;
        checkDeclared(permissions, input.permissions, "permissions");
        const required = input.permissions.filter((p) => permissions.required.includes(p));
        if (required.length) {
          const message = `${required.join(", ")} cannot be revoked; uninstall the app instead.`;
          throw new UnprocessableError([{ path: "permissions", message }]);
        }

        const revoked = new Set(input.permissions);
        const granted = current.grantedPermissions.filter((p) => !revoked.has(p));
        if (sameList(granted, current.grantedPermissions)) {
          return unchanged(await viewOf(scope, ctx, member, miniApp, current));
        }
        const row = await scope.installations.update(ctx.workspaceId, input.app, {
          grantedPermissions: granted,
        });
        const view = await viewOf(scope, ctx, member, miniApp, row);
        return changed(view, {
          summary: { before: grantSummary(current), after: grantSummary(row) },
        });
      },
    });
  }

  /** The caller's own nav choice. It changes lists only, never what the caller may open. */
  async function setMemberChoice(
    ctx: CallContext,
    input: MemberChoiceInput,
  ): Promise<InstallationView> {
    return runAudited(auditDeps, ctx, {
      action: CHOICE_ACTIONS[input.choice],
      app: PLATFORM_APP,
      target: installationTarget(input.app),
      run: async (scope) => {
        const { membership: member, app: callerApp } = await callerApps.loadOne(ctx, input.app);
        if (callerApp === null || !callerApp.accessible) throw new NotFoundError();
        if (callerApp.installation.activationPolicy === REQUIRED_POLICY) {
          throw new ConflictError("This app is required in this workspace.");
        }
        if (callerApp.choice === input.choice) {
          return unchanged(toInstallationView(callerApp, member.role));
        }

        await scope.choices.upsert(ctx.workspaceId, input.app, member.userId, input.choice);
        const { miniApp, installation } = callerApp;
        const updated = toCallerApp(ctx, member.role, miniApp, installation, input.choice);
        return changed(toInstallationView(updated, member.role));
      },
    });
  }

  function listCatalog() {
    return catalog.list().map(toCatalogEntry);
  }

  /** Owners see every installation, to manage it; other members see what they can open. */
  async function listInstallations(ctx: CallContext): Promise<readonly InstallationView[]> {
    const { membership: member, apps } = await callerApps.load(ctx);
    const visible = member.role === OWNER ? apps : apps.filter((app) => app.accessible);
    return visible.map((app) => toInstallationView(app, member.role));
  }

  return {
    listCatalog,
    listInstallations,
    install,
    enable: changeStatus("enable", MINI_APP_AUDIT_ACTIONS.enabled),
    disable: changeStatus("disable", MINI_APP_AUDIT_ACTIONS.disabled),
    uninstall: changeStatus("uninstall", MINI_APP_AUDIT_ACTIONS.uninstalled),
    schedulePurge: purge,
    cancelPurge: changeStatus("cancel_purge", MINI_APP_AUDIT_ACTIONS.purgeCancelled),
    configure,
    grantPermissions,
    revokePermissions,
    setMemberChoice,
  };
}

export type InstallationUseCases = ReturnType<typeof createInstallationUseCases>;
