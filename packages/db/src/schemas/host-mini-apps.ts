import { primaryId, timestamps } from "@anbase/db";
import {
  ACTIVATION_POLICIES,
  HOST_PERMISSIONS,
  INSTALLATION_STATUSES,
  type InstallationStatus,
  MEMBER_CHOICES,
  MINI_APP_AUDIENCES,
  type MiniAppSettings,
} from "@khizana/shared/host";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import {
  allInList,
  inList,
  instantColumn,
  workspaceFkColumn,
  workspaceIdColumn,
} from "./host-columns";

const PURGE_PENDING = "purge_pending" satisfies InstallationStatus;

export const miniAppInstallation = pgTable(
  "mini_app_installation",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    app: text("app").notNull(),
    status: text("status", { enum: INSTALLATION_STATUSES }).notNull(),
    audience: text("audience", { enum: MINI_APP_AUDIENCES }).notNull(),
    activationPolicy: text("activation_policy", { enum: ACTIVATION_POLICIES }).notNull(),
    settings: jsonb("settings").$type<MiniAppSettings>().notNull(),
    grantedPermissions: text("granted_permissions", { enum: HOST_PERMISSIONS }).array().notNull(),
    grantedForVersion: text("granted_for_version").notNull(),
    grantedBy: text("granted_by").notNull(),
    grantedAt: instantColumn("granted_at").notNull(),
    installedVersion: text("installed_version").notNull(),
    installedBy: text("installed_by").notNull(),
    statusChangedAt: instantColumn("status_changed_at").notNull(),
    purgeAfter: instantColumn("purge_after"),
    purgedAt: instantColumn("purged_at"),
    ...timestamps,
  },
  (t) => [
    unique("mini_app_installation_ws_app_uq").on(t.workspaceId, t.app),
    check("mini_app_installation_status_ck", inList(t.status, INSTALLATION_STATUSES)),
    check("mini_app_installation_audience_ck", inList(t.audience, MINI_APP_AUDIENCES)),
    check("mini_app_installation_policy_ck", inList(t.activationPolicy, ACTIVATION_POLICIES)),
    check(
      "mini_app_installation_permissions_ck",
      allInList(t.grantedPermissions, HOST_PERMISSIONS),
    ),
    check(
      "mini_app_installation_purge_ck",
      sql`(${inList(t.status, [PURGE_PENDING])}) = (${t.purgeAfter} is not null)`,
    ),
    index("mini_app_installation_purge_due_idx")
      .on(t.purgeAfter)
      .where(inList(t.status, [PURGE_PENDING])),
  ],
);

export const miniAppMemberChoice = pgTable(
  "mini_app_member_choice",
  {
    workspaceId: workspaceIdColumn(),
    app: text("app").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    choice: text("choice", { enum: MEMBER_CHOICES }).notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.app, t.userId] }),
    foreignKey({
      name: "mini_app_member_choice_installation_fk",
      columns: [t.workspaceId, t.app],
      foreignColumns: [miniAppInstallation.workspaceId, miniAppInstallation.app],
    }).onDelete("cascade"),
    index("mini_app_member_choice_ws_user_idx").on(t.workspaceId, t.userId),
    check("mini_app_member_choice_ck", inList(t.choice, MEMBER_CHOICES)),
  ],
);
