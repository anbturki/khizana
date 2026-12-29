import type {
  KindSelector,
  ReferenceEmbedder,
  ReferenceResolver,
  ResourceKindDefinition,
} from "@khizana/host-sdk";
import type {
  LinkKind,
  LinkKindTraits,
  ResolverCapability,
  ResourceRef,
} from "@khizana/shared/host";

export const RESOLVER_REGISTRY_KINDS = ["manifest"] as const;
export type ResolverRegistryKind = (typeof RESOLVER_REGISTRY_KINDS)[number];

export interface LinkKindRule extends LinkKindTraits {
  readonly name: LinkKind;
  /** Null for a host kind, which links any two resources. */
  readonly from: readonly KindSelector[] | null;
  readonly to: readonly KindSelector[] | null;
}

export interface ResolverRegistry {
  resolverFor(app: string): ReferenceResolver | null;
  embedderFor(app: string): ReferenceEmbedder | null;
  linkKind(kind: string): LinkKindRule | null;
  resourceKind(app: string, kind: string): ResourceKindDefinition | null;
  capabilities(app: string): ReadonlySet<ResolverCapability>;
  iconKeys(app: string): ReadonlySet<string>;
  /** Apps with a resource kind whose pasted-URL pattern matches the input. */
  matchingApps(input: string): readonly string[];
  /** Host symmetric kinds plus the symmetric kinds the catalog's apps declare. */
  symmetricLinkKinds(): readonly LinkKind[];
}

const SELECTOR_SEPARATOR = "/";
const SELECTOR_WILDCARD = "*";

export function matchesSelector(selectors: readonly KindSelector[], ref: ResourceRef): boolean {
  return selectors.some((selector) => {
    const [app, kind] = selector.split(SELECTOR_SEPARATOR);
    const kindMatches = kind === SELECTOR_WILDCARD || kind === ref.kind;
    return app === ref.app && kindMatches;
  });
}
