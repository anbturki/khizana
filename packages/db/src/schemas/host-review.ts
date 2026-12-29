import { primaryId, timestamps } from "@anbase/db";
import { REVIEW_ALGORITHM_KINDS, REVIEW_GRADES } from "@khizana/shared/host";
import { check, index, integer, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { inList, instantColumn, workspaceFkColumn } from "./host-columns";

/** The scheduling state of one item for one member; the app owns what the item is. */
export const reviewCard = pgTable(
  "review_card",
  {
    workspaceId: workspaceFkColumn(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    app: text("app").notNull(),
    itemKind: text("item_kind").notNull(),
    itemId: text("item_id").notNull(),
    algorithm: text("algorithm", { enum: REVIEW_ALGORITHM_KINDS }).notNull(),
    algorithmVersion: text("algorithm_version").notNull(),
    state: jsonb("state").notNull(),
    dueAt: instantColumn("due_at").notNull(),
    reps: integer("reps").notNull(),
    lapses: integer("lapses").notNull(),
    lastGrade: text("last_grade", { enum: REVIEW_GRADES }).notNull(),
    lastReviewedAt: instantColumn("last_reviewed_at").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.userId, t.app, t.itemKind, t.itemId] }),
    index("review_card_due_idx").on(t.workspaceId, t.userId, t.app, t.dueAt),
    check("review_card_algorithm_ck", inList(t.algorithm, REVIEW_ALGORITHM_KINDS)),
    check("review_card_grade_ck", inList(t.lastGrade, REVIEW_GRADES)),
  ],
);

/** One row per rating, kept so parameters can be trained later. */
export const reviewLog = pgTable(
  "review_log",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    app: text("app").notNull(),
    itemKind: text("item_kind").notNull(),
    itemId: text("item_id").notNull(),
    grade: text("grade", { enum: REVIEW_GRADES }).notNull(),
    algorithm: text("algorithm", { enum: REVIEW_ALGORITHM_KINDS }).notNull(),
    algorithmVersion: text("algorithm_version").notNull(),
    log: jsonb("log").notNull(),
    reviewedAt: instantColumn("reviewed_at").notNull(),
  },
  (t) => [
    index("review_log_item_idx").on(
      t.workspaceId,
      t.userId,
      t.app,
      t.itemKind,
      t.itemId,
      t.reviewedAt,
    ),
    check("review_log_algorithm_ck", inList(t.algorithm, REVIEW_ALGORITHM_KINDS)),
    check("review_log_grade_ck", inList(t.grade, REVIEW_GRADES)),
  ],
);
