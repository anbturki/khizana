import type { ResourceRef, SearchLanguage } from "@khizana/shared/host";

export const SEARCH_INDEX_KINDS = ["postgres_fts"] as const;
export type SearchIndexKind = (typeof SEARCH_INDEX_KINDS)[number];

export interface SearchDocumentKey {
  readonly workspaceId: string;
  readonly app: string;
  readonly kind: string;
  readonly resourceId: string;
}

export interface SearchDocument extends SearchDocumentKey {
  readonly title: string;
  readonly body: string;
  readonly tags: readonly string[];
  readonly language: SearchLanguage;
  readonly resourceUpdatedAt: Date;
}

export interface SearchQuery {
  readonly workspaceId: string;
  readonly text: string;
  /** The apps the caller may read; empty matches nothing. */
  readonly apps: readonly string[];
  /** Absent or empty: every kind. */
  readonly kinds?: readonly string[];
  /** Documents carrying every one of these tags. */
  readonly tags?: readonly string[];
  /** Exclusive. */
  readonly updatedAfter?: Date;
  /** Exclusive. */
  readonly updatedBefore?: Date;
  /** Capped by the adapter. */
  readonly limit: number;
}

export interface SearchCandidate {
  readonly ref: ResourceRef;
  /** Plain text, no markup. */
  readonly snippet: string;
  readonly rank: number;
  readonly resourceUpdatedAt: Date;
}

/** One heading section of a resource, indexed apart from the resource's own document. */
export interface SearchSection {
  readonly sectionId: string;
  readonly title: string;
  readonly body: string;
}

export interface SearchSections extends SearchDocumentKey {
  readonly tags: readonly string[];
  readonly language: SearchLanguage;
  readonly resourceUpdatedAt: Date;
  readonly sections: readonly SearchSection[];
}

export interface SectionQuery {
  readonly workspaceId: string;
  readonly app: string;
  readonly kind: string;
  readonly text: string;
  /** Absent: every resource of the kind; empty matches nothing. */
  readonly resourceIds?: readonly string[];
  /** Sections of resources carrying every one of these tags. */
  readonly tags?: readonly string[];
  /** Exclusive. */
  readonly updatedAfter?: Date;
  /** Capped by the adapter. */
  readonly limit: number;
}

export interface SectionCandidate extends SearchCandidate {
  readonly sectionId: string;
}

export interface SearchScope {
  readonly workspaceId: string;
  readonly app: string;
}

export interface SearchIndex {
  /** Idempotent per key. */
  upsert(doc: SearchDocument): Promise<void>;
  /** Removes the document and its sections. */
  remove(key: SearchDocumentKey): Promise<void>;
  /** Counts the documents removed; their sections go with them. */
  removeAllFor(scope: SearchScope): Promise<number>;
  /** Best match first. */
  query(q: SearchQuery): Promise<readonly SearchCandidate[]>;
  /** Replaces every section of the resource with these. */
  replaceSections(doc: SearchSections): Promise<void>;
  /** Best match first. */
  querySections(q: SectionQuery): Promise<readonly SectionCandidate[]>;
}
