import type { EffectiveStatus, MemberChoice, WorkspaceRole } from "@khizana/shared/host";
import type { AppAccess, AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { Membership, MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import { canAccess, isShown } from "./access";
import type { MiniAppCatalog, RegisteredMiniApp } from "./catalog-port";
import { effectiveStatus } from "./grant";
import type { Installation, InstallationRepository, MemberChoiceRepository } from "./repositories";

export interface CallerApp {
  readonly miniApp: RegisteredMiniApp;
  readonly installation: Installation;
  readonly status: EffectiveStatus;
  readonly choice: MemberChoice | null;
  readonly accessible: boolean;
  readonly shown: boolean;
}

export interface CallerApps {
  readonly membership: Membership;
  /** Installations of catalog apps; an installed app that left the catalog is not listed. */
  readonly apps: readonly CallerApp[];
}

export interface InstallationReads {
  readonly installations: InstallationRepository;
  readonly choices: MemberChoiceRepository;
}

export interface CallerAppsDeps {
  readonly catalog: MiniAppCatalog;
  readonly membership: MembershipPort;
  readonly reads: InstallationReads;
}

const VIEWER: WorkspaceRole = "viewer";

export function toCallerApp(
  ctx: CallContext,
  role: WorkspaceRole,
  miniApp: RegisteredMiniApp,
  installation: Installation,
  choice: MemberChoice | null,
): CallerApp {
  const status = effectiveStatus(installation, miniApp.manifest.permissions.required);
  const accessible = canAccess({
    status,
    audience: installation.audience,
    role,
    app: installation.app,
    scope: ctx.miniAppScope,
  });
  const shown = accessible && isShown(installation.activationPolicy, choice);
  return { miniApp, installation, status, choice, accessible, shown };
}

/** The registry's view of which apps a caller may use; every call checks membership first. */
export function createCallerApps(deps: CallerAppsDeps) {
  const { catalog, membership, reads } = deps;

  async function load(ctx: CallContext): Promise<CallerApps> {
    const member = await requireMember(membership, ctx, VIEWER);
    const [installations, choices] = await Promise.all([
      reads.installations.listByWorkspace(ctx.workspaceId),
      reads.choices.listForUser(ctx.workspaceId, member.userId),
    ]);
    const apps: CallerApp[] = [];
    for (const installation of installations) {
      const miniApp = catalog.get(installation.app);
      if (miniApp === null) continue;
      const choice = choices.get(installation.app) ?? null;
      apps.push(toCallerApp(ctx, member.role, miniApp, installation, choice));
    }
    return { membership: member, apps };
  }

  /** Null when the app is not in the catalog or not installed in the workspace. */
  async function loadOne(
    ctx: CallContext,
    app: string,
  ): Promise<{ membership: Membership; app: CallerApp | null }> {
    const member = await requireMember(membership, ctx, VIEWER);
    const miniApp = catalog.get(app);
    if (miniApp === null) return { membership: member, app: null };
    const [installation, choice] = await Promise.all([
      reads.installations.find(ctx.workspaceId, app),
      reads.choices.find(ctx.workspaceId, app, member.userId),
    ]);
    if (installation === null) return { membership: member, app: null };
    return {
      membership: member,
      app: toCallerApp(ctx, member.role, miniApp, installation, choice),
    };
  }

  const appAccess: AppAccessPort = {
    async forCaller(ctx): Promise<AppAccess> {
      const { membership: member, apps } = await load(ctx);
      const accessible = apps.filter((app) => app.accessible).map((app) => app.installation.app);
      const shown = apps.filter((app) => app.shown).map((app) => app.installation.app);
      return { role: member.role, accessible: new Set(accessible), shown: new Set(shown) };
    },
  };

  return { load, loadOne, appAccess };
}

export type CallerAppsReader = ReturnType<typeof createCallerApps>;
