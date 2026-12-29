import { timestamps } from "@anbase/db";
import { SEARCH_LANGUAGES } from "@khizana/shared/host";
import { check, customType, index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { inList, instantColumn, workspaceFkColumn } from "./host-columns";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const searchDocument = pgTable(
  "search_document",
  {
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    kind: text("kind").notNull(),
    resourceId: text("resource_id").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    tags: text("tags").array().notNull(),
    language: text("language", { enum: SEARCH_LANGUAGES }).notNull(),
    searchVector: tsvector("search_vector").notNull(),
    resourceUpdatedAt: instantColumn("resource_updated_at").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.app, t.kind, t.resourceId] }),
    index("search_document_vector_idx").using("gin", t.searchVector),
    index("search_document_tags_idx").using("gin", t.tags),
    index("search_document_recent_idx").on(t.workspaceId, t.resourceUpdatedAt),
    check("search_document_language_ck", inList(t.language, SEARCH_LANGUAGES)),
  ],
);

/** One heading section of a resource, searched apart from the resource's own document. */
export const searchSection = pgTable(
  "search_section",
  {
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    kind: text("kind").notNull(),
    resourceId: text("resource_id").notNull(),
    sectionId: text("section_id").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    tags: text("tags").array().notNull(),
    language: text("language", { enum: SEARCH_LANGUAGES }).notNull(),
    searchVector: tsvector("search_vector").notNull(),
    resourceUpdatedAt: instantColumn("resource_updated_at").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.app, t.kind, t.resourceId, t.sectionId] }),
    index("search_section_vector_idx").using("gin", t.searchVector),
    check("search_section_language_ck", inList(t.language, SEARCH_LANGUAGES)),
  ],
);
