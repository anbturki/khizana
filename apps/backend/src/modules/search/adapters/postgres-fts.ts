import { type HostDbExecutor, searchDocument, searchSection } from "@khizana/db/host";
import { HOST_LIMITS, type SearchLanguage } from "@khizana/shared/host";
import { and, arrayContains, asc, desc, eq, gt, inArray, lt, type SQL, sql } from "drizzle-orm";
import type {
  SearchCandidate,
  SearchDocumentKey,
  SearchIndex,
  SearchQuery,
  SectionCandidate,
  SectionQuery,
} from "../core/search-index-port";

export const DEFAULT_MAX_CANDIDATES = HOST_LIMITS.searchMaxHits * HOST_LIMITS.searchOverfetch;

const TAGS_LANGUAGE = "simple" satisfies SearchLanguage;
const WEIGHTS = { title: "A", body: "B", tags: "C" } as const;
// Empty selection markers keep the snippet plain text, safe to show on every surface.
const HEADLINE_OPTIONS = 'StartSel="", StopSel=""';
const TAG_SEPARATOR = " ";

function regconfig(language: SearchLanguage): SQL {
  return sql`${language}::regconfig`;
}

function weighted(language: SearchLanguage, text: string, weight: string): SQL {
  return sql`setweight(to_tsvector(${regconfig(language)}, ${text}), ${weight})`;
}

function vectorOf(language: SearchLanguage, title: string, body: string, tags: string[]): SQL {
  return sql`${weighted(language, title, WEIGHTS.title)}
    || ${weighted(language, body, WEIGHTS.body)}
    || ${weighted(TAGS_LANGUAGE, tags.join(TAG_SEPARATOR), WEIGHTS.tags)}`;
}

function sectionKey(key: SearchDocumentKey): SQL | undefined {
  return and(
    eq(searchSection.workspaceId, key.workspaceId),
    eq(searchSection.app, key.app),
    eq(searchSection.kind, key.kind),
    eq(searchSection.resourceId, key.resourceId),
  );
}

function sectionFilters(q: SectionQuery): (SQL | undefined)[] {
  return [
    q.resourceIds === undefined ? undefined : inArray(searchSection.resourceId, [...q.resourceIds]),
    q.tags?.length ? arrayContains(searchSection.tags, [...q.tags]) : undefined,
    q.updatedAfter ? gt(searchSection.resourceUpdatedAt, q.updatedAfter) : undefined,
  ];
}

function documentKey(key: SearchDocumentKey): SQL | undefined {
  return and(
    eq(searchDocument.workspaceId, key.workspaceId),
    eq(searchDocument.app, key.app),
    eq(searchDocument.kind, key.kind),
    eq(searchDocument.resourceId, key.resourceId),
  );
}

function clampLimit(requested: number, max: number): number {
  return Math.min(Math.max(Math.trunc(requested), 0), max);
}

function filters(q: SearchQuery): (SQL | undefined)[] {
  return [
    q.kinds?.length ? inArray(searchDocument.kind, [...q.kinds]) : undefined,
    q.tags?.length ? arrayContains(searchDocument.tags, [...q.tags]) : undefined,
    q.updatedAfter ? gt(searchDocument.resourceUpdatedAt, q.updatedAfter) : undefined,
    q.updatedBefore ? lt(searchDocument.resourceUpdatedAt, q.updatedBefore) : undefined,
  ];
}

export function createPostgresFtsSearchIndex(
  exec: HostDbExecutor,
  languages: readonly SearchLanguage[],
  maxCandidates: number = DEFAULT_MAX_CANDIDATES,
): SearchIndex {
  if (!languages.length) throw new Error("the search index needs at least one language");

  function tsquery(text: string): SQL {
    const perLanguage = languages.map(
      (language) => sql`websearch_to_tsquery(${regconfig(language)}, ${text})`,
    );
    return sql`(${sql.join(perLanguage, sql` || `)})`;
  }

  return {
    async upsert(doc) {
      const tags = [...doc.tags];
      const searchVector = vectorOf(doc.language, doc.title, doc.body, tags);
      const content = {
        title: doc.title,
        body: doc.body,
        tags,
        language: doc.language,
        searchVector,
        resourceUpdatedAt: doc.resourceUpdatedAt,
      };
      await exec
        .insert(searchDocument)
        .values({
          workspaceId: doc.workspaceId,
          app: doc.app,
          kind: doc.kind,
          resourceId: doc.resourceId,
          ...content,
        })
        .onConflictDoUpdate({
          target: [
            searchDocument.workspaceId,
            searchDocument.app,
            searchDocument.kind,
            searchDocument.resourceId,
          ],
          set: content,
        });
    },

    async remove(key) {
      await exec.delete(searchSection).where(sectionKey(key));
      await exec.delete(searchDocument).where(documentKey(key));
    },

    async removeAllFor(scope) {
      await exec
        .delete(searchSection)
        .where(
          and(eq(searchSection.workspaceId, scope.workspaceId), eq(searchSection.app, scope.app)),
        );
      const removed = await exec
        .delete(searchDocument)
        .where(
          and(eq(searchDocument.workspaceId, scope.workspaceId), eq(searchDocument.app, scope.app)),
        )
        .returning({ resourceId: searchDocument.resourceId });
      return removed.length;
    },

    async query(q) {
      const limit = clampLimit(q.limit, maxCandidates);
      const blank = q.text.trim() === "";
      if (blank || !q.apps.length || !limit) return [];

      const query = tsquery(q.text);
      const rank = sql<number>`ts_rank_cd(${searchDocument.searchVector}, ${query})`;
      const candidates = exec
        .select({
          app: searchDocument.app,
          kind: searchDocument.kind,
          resourceId: searchDocument.resourceId,
          language: searchDocument.language,
          body: searchDocument.body,
          resourceUpdatedAt: searchDocument.resourceUpdatedAt,
          rank: rank.as("rank"),
        })
        .from(searchDocument)
        .where(
          and(
            eq(searchDocument.workspaceId, q.workspaceId),
            inArray(searchDocument.app, [...q.apps]),
            sql`${searchDocument.searchVector} @@ ${query}`,
            ...filters(q),
          ),
        )
        .orderBy(
          desc(rank),
          desc(searchDocument.resourceUpdatedAt),
          asc(searchDocument.app),
          asc(searchDocument.kind),
          asc(searchDocument.resourceId),
        )
        .limit(limit)
        .as("candidate");

      // ts_headline runs over the limited rows only: the docs call it slow.
      const rows = await exec
        .select({
          app: candidates.app,
          kind: candidates.kind,
          resourceId: candidates.resourceId,
          resourceUpdatedAt: candidates.resourceUpdatedAt,
          rank: candidates.rank,
          snippet: sql<string>`ts_headline(${candidates.language}::regconfig, ${candidates.body}, ${query}, ${HEADLINE_OPTIONS})`,
        })
        .from(candidates)
        .orderBy(
          desc(candidates.rank),
          desc(candidates.resourceUpdatedAt),
          asc(candidates.app),
          asc(candidates.kind),
          asc(candidates.resourceId),
        );

      return rows.map(
        (row): SearchCandidate => ({
          ref: { app: row.app, kind: row.kind, id: row.resourceId },
          snippet: row.snippet,
          rank: row.rank,
          resourceUpdatedAt: row.resourceUpdatedAt,
        }),
      );
    },

    async replaceSections(doc) {
      await exec.delete(searchSection).where(sectionKey(doc));
      if (!doc.sections.length) return;
      const tags = [...doc.tags];
      const rows = doc.sections.map((section) => ({
        workspaceId: doc.workspaceId,
        app: doc.app,
        kind: doc.kind,
        resourceId: doc.resourceId,
        sectionId: section.sectionId,
        title: section.title,
        body: section.body,
        tags,
        language: doc.language,
        searchVector: vectorOf(doc.language, section.title, section.body, tags),
        resourceUpdatedAt: doc.resourceUpdatedAt,
      }));
      await exec.insert(searchSection).values(rows);
    },

    async querySections(q) {
      const limit = clampLimit(q.limit, maxCandidates);
      const blank = q.text.trim() === "";
      const noResources = q.resourceIds !== undefined && !q.resourceIds.length;
      if (blank || noResources || !limit) return [];

      const query = tsquery(q.text);
      const rank = sql<number>`ts_rank_cd(${searchSection.searchVector}, ${query})`;
      const candidates = exec
        .select({
          app: searchSection.app,
          kind: searchSection.kind,
          resourceId: searchSection.resourceId,
          sectionId: searchSection.sectionId,
          language: searchSection.language,
          body: searchSection.body,
          resourceUpdatedAt: searchSection.resourceUpdatedAt,
          rank: rank.as("rank"),
        })
        .from(searchSection)
        .where(
          and(
            eq(searchSection.workspaceId, q.workspaceId),
            eq(searchSection.app, q.app),
            eq(searchSection.kind, q.kind),
            sql`${searchSection.searchVector} @@ ${query}`,
            ...sectionFilters(q),
          ),
        )
        .orderBy(
          desc(rank),
          desc(searchSection.resourceUpdatedAt),
          asc(searchSection.resourceId),
          asc(searchSection.sectionId),
        )
        .limit(limit)
        .as("candidate");

      const rows = await exec
        .select({
          app: candidates.app,
          kind: candidates.kind,
          resourceId: candidates.resourceId,
          sectionId: candidates.sectionId,
          resourceUpdatedAt: candidates.resourceUpdatedAt,
          rank: candidates.rank,
          snippet: sql<string>`ts_headline(${candidates.language}::regconfig, ${candidates.body}, ${query}, ${HEADLINE_OPTIONS})`,
        })
        .from(candidates)
        .orderBy(
          desc(candidates.rank),
          desc(candidates.resourceUpdatedAt),
          asc(candidates.resourceId),
          asc(candidates.sectionId),
        );

      return rows.map(
        (row): SectionCandidate => ({
          ref: { app: row.app, kind: row.kind, id: row.resourceId },
          sectionId: row.sectionId,
          snippet: row.snippet,
          rank: row.rank,
          resourceUpdatedAt: row.resourceUpdatedAt,
        }),
      );
    },
  };
}
