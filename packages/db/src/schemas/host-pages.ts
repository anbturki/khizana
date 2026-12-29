import { primaryId, timestamps } from "@anbase/db";
import {
  DEFAULT_MINI_APP_ACCENT,
  DEFAULT_PAGE_KIND,
  MINI_APP_ACCENTS,
  PAGE_KINDS,
} from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { inList, instantColumn, workspaceFkColumn } from "./host-columns";

// A space and its root page reference each other, and drizzle cannot emit a deferrable key, so
// root_page_id and landing_page_id carry no foreign key; the use case keeps them inside the space.
export const space = pgTable(
  "space",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    rootPageId: uuid("root_page_id").notNull(),
    name: text("name").notNull(),
    icon: text("icon"),
    accent: text("accent", { enum: MINI_APP_ACCENTS }).notNull().default(DEFAULT_MINI_APP_ACCENT),
    landingPageId: uuid("landing_page_id"),
    ownerApp: text("owner_app"),
    ...timestamps,
  },
  (t) => [
    unique("space_ws_id_uq").on(t.workspaceId, t.id),
    unique("space_root_page_uq").on(t.rootPageId),
    check("space_accent_ck", inList(t.accent, MINI_APP_ACCENTS)),
  ],
);

/** A titled page in a space's tree; `doc` holds the content of its `kind`. */
export const page = pgTable(
  "page",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    spaceId: uuid("space_id").notNull(),
    parentId: uuid("parent_id"),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    icon: text("icon"),
    kind: text("kind", { enum: PAGE_KINDS }).notNull().default(DEFAULT_PAGE_KIND),
    doc: jsonb("doc").notNull(),
    docVersion: integer("doc_version").notNull().default(1),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    createdAgent: jsonb("created_agent"),
    updatedAgent: jsonb("updated_agent"),
    deletedAt: instantColumn("deleted_at"),
    ...timestamps,
  },
  (t) => [
    unique("page_ws_id_uq").on(t.workspaceId, t.id),
    foreignKey({
      name: "page_space_fk",
      columns: [t.workspaceId, t.spaceId],
      foreignColumns: [space.workspaceId, space.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "page_parent_fk",
      columns: [t.workspaceId, t.parentId],
      foreignColumns: [t.workspaceId, t.id],
    }).onDelete("cascade"),
    uniqueIndex("page_space_root_uq").on(t.spaceId).where(sql`${t.parentId} is null`),
    index("page_space_tree_idx").on(t.workspaceId, t.spaceId, t.parentId, t.position),
    index("page_ws_live_idx").on(t.workspaceId).where(sql`${t.deletedAt} is null`),
    check("page_kind_ck", inList(t.kind, PAGE_KINDS)),
    check("page_doc_version_ck", sql`${t.docVersion} >= 1`),
    check("page_position_ck", sql`${t.position} >= 0`),
    check("page_not_own_parent_ck", sql`${t.parentId} is null or ${t.parentId} <> ${t.id}`),
  ],
);

/** A space a member shows on home and in the rail, in their own order. */
export const spacePin = pgTable(
  "space_pin",
  {
    workspaceId: workspaceFkColumn(),
    memberId: text("member_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    spaceId: uuid("space_id").notNull(),
    position: integer("position").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.memberId, t.spaceId] }),
    foreignKey({
      name: "space_pin_space_fk",
      columns: [t.workspaceId, t.spaceId],
      foreignColumns: [space.workspaceId, space.id],
    }).onDelete("cascade"),
    check("space_pin_position_ck", sql`${t.position} >= 0`),
  ],
);

/** A saved body of a page at one `doc_version`. */
export const pageVersion = pgTable(
  "page_version",
  {
    workspaceId: workspaceFkColumn(),
    pageId: uuid("page_id").notNull(),
    version: integer("version").notNull(),
    doc: jsonb("doc").notNull(),
    actorId: text("actor_id").notNull(),
    agent: jsonb("agent"),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.pageId, t.version] }),
    foreignKey({
      name: "page_version_page_fk",
      columns: [t.workspaceId, t.pageId],
      foreignColumns: [page.workspaceId, page.id],
    }).onDelete("cascade"),
    check("page_version_version_ck", sql`${t.version} >= 1`),
  ],
);
