import type { ReferenceResolver, ResourceKindDefinition } from "@khizana/host-sdk";
import type { ResolverCapability } from "@khizana/shared/host";
import type { AppAccessPort } from "../../shared/app-access-port";
import { MINI_APP_SCOPE_ALL, type MiniAppScope } from "../../shared/call-context";
import type { ResolverRegistry } from "./resolver-registry-port";

/** Resources the host owns itself (pages), resolved like an app's but never in the catalog. */
export interface HostedResources {
  readonly app: string;
  readonly resourceKinds: readonly ResourceKindDefinition[];
  readonly resolver: ReferenceResolver;
}

const NO_CAPABILITIES: ReadonlySet<ResolverCapability> = new Set();
const NO_ICON_KEYS: ReadonlySet<string> = new Set();

/** The catalog's registry with the host's own resources answered first. */
export function withHostedResources(
  base: ResolverRegistry,
  hosted: readonly HostedResources[],
): ResolverRegistry {
  const byApp = new Map(hosted.map((entry) => [entry.app, entry]));
  return {
    ...base,
    resolverFor: (app) => byApp.get(app)?.resolver ?? base.resolverFor(app),
    resourceKind(app, kind) {
      const entry = byApp.get(app);
      if (entry === undefined) return base.resourceKind(app, kind);
      return entry.resourceKinds.find((definition) => definition.kind === kind) ?? null;
    },
    capabilities: (app) => (byApp.has(app) ? NO_CAPABILITIES : base.capabilities(app)),
    iconKeys: (app) => (byApp.has(app) ? NO_ICON_KEYS : base.iconKeys(app)),
  };
}

function inScope(scope: MiniAppScope, app: string): boolean {
  return scope === MINI_APP_SCOPE_ALL || scope.includes(app);
}

/**
 * A member reaches the host's own resources unless the call is narrowed to certain apps that do
 * not name them; the base port still decides membership and role, the resolver each resource.
 */
export function withHostedApps(base: AppAccessPort, apps: readonly string[]): AppAccessPort {
  return {
    async forCaller(ctx) {
      const access = await base.forCaller(ctx);
      const reached = apps.filter((app) => inScope(ctx.miniAppScope, app));
      return {
        ...access,
        accessible: new Set([...access.accessible, ...reached]),
        shown: new Set([...access.shown, ...reached]),
      };
    },
  };
}
