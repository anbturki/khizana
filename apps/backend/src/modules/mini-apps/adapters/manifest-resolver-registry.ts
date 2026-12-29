import {
  HOST_LINK_KIND_TRAITS,
  HOST_LINK_KINDS,
  type HostLinkKind,
  type LinkKind,
  type ResolverCapability,
  SYMMETRIC_LINK_KINDS,
} from "@khizana/shared/host";
import type { LinkKindRule, ResolverRegistry } from "../../references/core/resolver-registry-port";
import type { MiniAppCatalog, RegisteredMiniApp } from "../core/catalog-port";

function isHostLinkKind(kind: string): kind is HostLinkKind {
  return HOST_LINK_KINDS.some((hostKind) => hostKind === kind);
}

function hostRule(kind: HostLinkKind): LinkKindRule {
  return { name: kind, ...HOST_LINK_KIND_TRAITS[kind], from: null, to: null };
}

function appRules(app: RegisteredMiniApp): readonly LinkKindRule[] {
  return app.manifest.references.linkKinds.map((definition) => ({
    name: definition.name,
    symmetric: definition.symmetric,
    acyclic: definition.acyclic,
    maxOutgoing: definition.maxOutgoing,
    from: definition.from,
    to: definition.to,
  }));
}

function pathMatchers(app: RegisteredMiniApp): readonly RegExp[] {
  return app.manifest.references.resourceKinds.flatMap((definition) =>
    definition.pathPatterns.map((pattern) => new RegExp(pattern)),
  );
}

/** The catalog's reference declarations, read once when the host starts. */
export function createManifestResolverRegistry(catalog: MiniAppCatalog): ResolverRegistry {
  const apps = new Map(catalog.list().map((app) => [app.manifest.id, app]));
  const appLinkRules = new Map<string, LinkKindRule>(
    catalog
      .list()
      .flatMap(appRules)
      .map((rule): [string, LinkKindRule] => [rule.name, rule]),
  );
  const matchers = new Map([...apps].map(([id, app]) => [id, pathMatchers(app)]));
  const noCapabilities: ReadonlySet<ResolverCapability> = new Set();
  const capabilities = new Map(
    [...apps].map(([id, app]) => [id, new Set(app.manifest.references.capabilities)]),
  );
  const iconKeys = new Map(
    [...apps].map(([id, app]) => [id, new Set(app.manifest.references.iconKeys)]),
  );
  const symmetric: readonly LinkKind[] = [
    ...SYMMETRIC_LINK_KINDS,
    ...[...appLinkRules.values()].filter((rule) => rule.symmetric).map((rule) => rule.name),
  ];

  return {
    resolverFor: (app) => apps.get(app)?.resolver ?? null,
    embedderFor: (app) => apps.get(app)?.embedder ?? null,
    linkKind(kind) {
      if (isHostLinkKind(kind)) return hostRule(kind);
      return appLinkRules.get(kind) ?? null;
    },
    resourceKind(app, kind) {
      const kinds = apps.get(app)?.manifest.references.resourceKinds ?? [];
      return kinds.find((definition) => definition.kind === kind) ?? null;
    },
    capabilities: (app) => capabilities.get(app) ?? noCapabilities,
    iconKeys: (app) => iconKeys.get(app) ?? new Set(),
    matchingApps(input) {
      const matching = [...matchers].filter(([, patterns]) =>
        patterns.some((pattern) => pattern.test(input)),
      );
      return matching.map(([app]) => app);
    },
    symmetricLinkKinds: () => symmetric,
  };
}
