import {
  type HostPermission,
  REF_CONTRACT_VERSION,
  type RenderMode,
  type ResolverCapability,
} from "@khizana/shared/host";
import type { KindSelector, ResourceKindDefinition } from "../manifest";
import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";
import { declaresAny } from "./port-permissions";

const RESOURCE_KIND_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const SELECTOR_WILDCARD = "*";
const SEARCH_WRITE = "search.write" satisfies HostPermission;
const CAPABILITY = { match: "match", embed: "embed" } as const satisfies Record<
  string,
  ResolverCapability
>;
const EMBED_MODE = "embed" satisfies RenderMode;

function compiles(source: string): boolean {
  try {
    new RegExp(source);
    return true;
  } catch {
    return false;
  }
}

function checkResourceKind(
  definition: ResourceKindDefinition,
  at: string,
  issues: IssueList,
): void {
  if (!RESOURCE_KIND_PATTERN.test(definition.kind)) {
    issues.add(
      `${at}.kind`,
      "A kind is 1 to 32 lowercase letters, digits or dashes, starting with a letter.",
    );
  }
  if (!definition.renderModes.length) {
    issues.add(`${at}.renderModes`, "A kind declares at least one render mode.");
  }
  for (const pattern of definition.pathPatterns) {
    if (!compiles(pattern)) {
      issues.add(`${at}.pathPatterns`, `Pattern ${pattern} does not compile.`);
    }
  }
}

function checkCapabilities(app: MiniApp, at: string, issues: IssueList): void {
  const { capabilities, resourceKinds } = app.manifest.references;
  const offersEmbedMode = resourceKinds.some((kind) => kind.renderModes.includes(EMBED_MODE));
  if (offersEmbedMode && !capabilities.includes(CAPABILITY.embed)) {
    issues.add(`${at}.capabilities`, "Render mode embed needs capability embed.");
  }
  if (capabilities.includes(CAPABILITY.embed) && app.embedder === null) {
    issues.add(`${at}.capabilities`, "Capability embed needs an embedder.");
  }
  if (capabilities.includes(CAPABILITY.match) && app.resolver?.match === undefined) {
    issues.add(`${at}.capabilities`, "Capability match needs a resolver with match.");
  }
  if (resourceKinds.length && app.resolver === null) {
    issues.add(`${at}.resourceKinds`, "An app with resource kinds needs a resolver.");
  }
}

function checkSelector(selector: KindSelector, app: MiniApp, at: string, issues: IssueList): void {
  const [selectorApp = "", kind = "", ...rest] = selector.split("/");
  const wellFormed = selectorApp !== "" && kind !== "" && !rest.length;
  if (!wellFormed) {
    issues.add(at, `Selector ${selector} is not <app>/<kind> or <app>/*.`);
    return;
  }
  if (selectorApp !== app.manifest.id || kind === SELECTOR_WILDCARD) return;
  const declared = app.manifest.references.resourceKinds.some(
    (definition) => definition.kind === kind,
  );
  if (!declared) issues.add(at, `Selector ${selector} names a kind this app does not declare.`);
}

function checkLinkKinds(app: MiniApp, at: string, issues: IssueList): void {
  const { id, references } = app.manifest;
  for (const linkKind of references.linkKinds) {
    const linkAt = `${at}.linkKinds.${linkKind.name}`;
    if (!linkKind.name.startsWith(`${id}.`)) {
      issues.add(linkAt, `A link kind name starts with ${id}.`);
    }
    const selectors = [...linkKind.from, ...linkKind.to];
    for (const selector of selectors) checkSelector(selector, app, linkAt, issues);
  }
  for (const duplicate of findDuplicates(references.linkKinds.map((linkKind) => linkKind.name))) {
    issues.add(`${at}.linkKinds`, `Link kind ${duplicate} is declared more than once.`);
  }
}

function checkSearchable(app: MiniApp, at: string, issues: IssueList): void {
  const hasSearchableKind = app.manifest.references.resourceKinds.some((kind) => kind.searchable);
  if (declaresAny(app, [SEARCH_WRITE]) && !hasSearchableKind) {
    issues.add(
      `${at}.resourceKinds`,
      "Permission search.write needs at least one searchable kind.",
    );
  }
}

export function checkReferences(app: MiniApp, issues: IssueList): void {
  const { id, references } = app.manifest;
  const at = `${id}.references`;
  if (references.contractVersion !== REF_CONTRACT_VERSION) {
    issues.add(
      `${at}.contractVersion`,
      `The reference contract version is ${REF_CONTRACT_VERSION}.`,
    );
  }
  for (const definition of references.resourceKinds) {
    checkResourceKind(definition, `${at}.resourceKinds.${definition.kind}`, issues);
  }
  for (const duplicate of findDuplicates(references.resourceKinds.map((kind) => kind.kind))) {
    issues.add(`${at}.resourceKinds`, `Kind ${duplicate} is declared more than once.`);
  }
  checkCapabilities(app, at, issues);
  checkLinkKinds(app, at, issues);
  checkSearchable(app, at, issues);
}
