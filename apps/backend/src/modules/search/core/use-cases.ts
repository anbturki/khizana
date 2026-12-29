import { ForbiddenError, NotFoundError, UnprocessableError } from "@anbase/errors";
import type { OwnRef, ReferenceCard, SearchDocumentInput } from "@khizana/host-sdk";
import {
  formatRef,
  type HostLimits,
  type ResourceRef,
  SEARCH_LANGUAGES,
  type SearchLanguage,
  type WorkspaceRole,
} from "@khizana/shared/host";
import type { GuardedResolver } from "../../references/core/guarded-resolve";
import type { ResolverRegistry } from "../../references/core/resolver-registry-port";
import type { AppAccess, AppAccessPort } from "../../shared/app-access-port";
import { type CallContext, resolveContext } from "../../shared/call-context";
import { meetsRole } from "../../workspaces/core/membership-port";
import type {
  SearchCandidate,
  SearchIndex,
  SearchSection,
  SectionCandidate,
} from "./search-index-port";

export interface SearchWorkspaceInput {
  readonly text: string;
  /** Absent or empty: every app the caller may read. */
  readonly apps?: readonly string[];
  readonly kinds?: readonly string[];
  readonly tags?: readonly string[];
  readonly updatedAfter?: Date;
  readonly updatedBefore?: Date;
  readonly limit?: number;
}

export interface SearchHit {
  readonly ref: ResourceRef;
  readonly uri: string;
  /** The live card, never a stored snapshot. */
  readonly card: ReferenceCard;
  readonly snippet: string;
  readonly rank: number;
  readonly updatedAt: string;
}

export interface SectionsInput extends OwnRef {
  readonly tags: readonly string[];
  readonly language: SearchLanguage;
  readonly updatedAt: Date;
  readonly sections: readonly SearchSection[];
}

export interface SearchSectionsInput {
  readonly kind: string;
  readonly text: string;
  /** Absent: every resource of the kind; empty matches nothing. */
  readonly resourceIds?: readonly string[];
  readonly tags?: readonly string[];
  readonly updatedAfter?: Date;
  readonly limit?: number;
}

export interface SectionHit {
  readonly ref: ResourceRef;
  readonly sectionId: string;
  readonly snippet: string;
  readonly rank: number;
  readonly updatedAt: string;
}

export interface SearchUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly index: SearchIndex;
  readonly registry: ResolverRegistry;
  readonly guarded: GuardedResolver;
  readonly limits: HostLimits;
}

const EDITOR: WorkspaceRole = "editor";

function isSearchLanguage(value: string): boolean {
  return SEARCH_LANGUAGES.some((language) => language === value);
}

function requireWriter(access: AppAccess, app: string): void {
  if (!access.accessible.has(app)) throw new NotFoundError();
  if (!meetsRole(access.role, EDITOR)) throw new ForbiddenError();
}

function toSectionHit(candidate: SectionCandidate): SectionHit {
  return {
    ref: candidate.ref,
    sectionId: candidate.sectionId,
    snippet: candidate.snippet,
    rank: candidate.rank,
    updatedAt: candidate.resourceUpdatedAt.toISOString(),
  };
}

function toHit(candidate: SearchCandidate, card: ReferenceCard): SearchHit {
  return {
    ref: candidate.ref,
    uri: formatRef(candidate.ref),
    card,
    snippet: candidate.snippet,
    rank: candidate.rank,
    updatedAt: candidate.resourceUpdatedAt.toISOString(),
  };
}

export function createSearchUseCases(deps: SearchUseCaseDeps) {
  const { appAccess, index, registry, guarded, limits } = deps;

  /** Every hit passed the owning app's resolver for this caller, so search never shows more. */
  async function searchWorkspace(
    ctx: CallContext,
    input: SearchWorkspaceInput,
  ): Promise<readonly SearchHit[]> {
    const access = await appAccess.forCaller(ctx);
    const requested = input.apps?.length ? input.apps : [...access.accessible];
    const apps = requested.filter((app) => access.accessible.has(app));
    const text = input.text.trim().slice(0, limits.searchQueryChars);
    const limit = Math.min(input.limit ?? limits.searchMaxHits, limits.searchMaxHits);
    const nothingToSearch = text === "" || !apps.length || limit < 1;
    if (nothingToSearch) return [];

    const candidates = await index.query({
      workspaceId: ctx.workspaceId,
      text,
      apps,
      kinds: input.kinds,
      tags: input.tags,
      updatedAfter: input.updatedAfter,
      updatedBefore: input.updatedBefore,
      limit: limit * limits.searchOverfetch,
    });
    const cards = await guarded.cards(
      resolveContext(ctx, access.role),
      candidates.map((candidate) => candidate.ref),
      access.accessible,
    );
    const hits: SearchHit[] = [];
    for (const candidate of candidates) {
      const card = cards.get(formatRef(candidate.ref));
      if (card !== undefined) hits.push(toHit(candidate, card));
    }
    return hits.slice(0, limit);
  }

  function requireSearchable(app: string, kind: string): void {
    if (registry.resourceKind(app, kind)?.searchable !== true) {
      throw new UnprocessableError([{ path: "kind", message: "This kind is not searchable." }]);
    }
  }

  function requireLanguage(language: string): void {
    if (!isSearchLanguage(language)) {
      throw new UnprocessableError([{ path: "language", message: "Unknown search language." }]);
    }
  }

  /** Heading sections of one app's kind; every hit's resource passed its resolver. */
  async function searchSections(
    ctx: CallContext,
    app: string,
    input: SearchSectionsInput,
  ): Promise<readonly SectionHit[]> {
    const access = await appAccess.forCaller(ctx);
    const text = input.text.trim().slice(0, limits.searchQueryChars);
    const limit = Math.min(input.limit ?? limits.searchMaxHits, limits.searchMaxHits);
    const nothingToSearch = text === "" || !access.accessible.has(app) || limit < 1;
    if (nothingToSearch) return [];

    const candidates = await index.querySections({
      workspaceId: ctx.workspaceId,
      app,
      kind: input.kind,
      text,
      resourceIds: input.resourceIds,
      tags: input.tags,
      updatedAfter: input.updatedAfter,
      limit: limit * limits.searchOverfetch,
    });
    const cards = await guarded.cards(
      resolveContext(ctx, access.role),
      candidates.map((candidate) => candidate.ref),
      access.accessible,
    );
    return candidates
      .filter((candidate) => cards.has(formatRef(candidate.ref)))
      .slice(0, limit)
      .map(toSectionHit);
  }

  async function writeSections(ctx: CallContext, app: string, input: SectionsInput): Promise<void> {
    requireWriter(await appAccess.forCaller(ctx), app);
    requireSearchable(app, input.kind);
    requireLanguage(input.language);
    await index.replaceSections({
      workspaceId: ctx.workspaceId,
      app,
      kind: input.kind,
      resourceId: input.id,
      tags: input.tags,
      language: input.language,
      resourceUpdatedAt: input.updatedAt,
      sections: input.sections.map((section) => ({
        sectionId: section.sectionId,
        title: section.title.slice(0, limits.searchTitleChars),
        body: section.body.slice(0, limits.searchBodyChars),
      })),
    });
  }

  async function writeDocument(
    ctx: CallContext,
    app: string,
    doc: SearchDocumentInput,
  ): Promise<void> {
    requireWriter(await appAccess.forCaller(ctx), app);
    requireSearchable(app, doc.kind);
    requireLanguage(doc.language);
    await index.upsert({
      workspaceId: ctx.workspaceId,
      app,
      kind: doc.kind,
      resourceId: doc.id,
      title: doc.title.slice(0, limits.searchTitleChars),
      body: doc.body.slice(0, limits.searchBodyChars),
      tags: doc.tags,
      language: doc.language,
      resourceUpdatedAt: doc.updatedAt,
    });
  }

  async function removeDocument(ctx: CallContext, app: string, ref: OwnRef): Promise<void> {
    requireWriter(await appAccess.forCaller(ctx), app);
    await index.remove({
      workspaceId: ctx.workspaceId,
      app,
      kind: ref.kind,
      resourceId: ref.id,
    });
  }

  return { searchWorkspace, searchSections, writeDocument, writeSections, removeDocument };
}

export type SearchUseCases = ReturnType<typeof createSearchUseCases>;
