import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { instantColumn, workspaceFkColumn } from "./host-columns";

/** A mail domain one workspace app has claimed; a name belongs to one workspace at a time. */
export const mailDomain = pgTable(
  "mail_domain",
  {
    workspaceId: workspaceFkColumn(),
    name: text("name").primaryKey(),
    app: text("app").notNull(),
    claimedBy: text("claimed_by").references(() => user.id, { onDelete: "set null" }),
    claimedAt: instantColumn("claimed_at").notNull().defaultNow(),
    inboundReady: boolean("inbound_ready").notNull().default(false),
    sendingReady: boolean("sending_ready").notNull().default(false),
    checkedAt: instantColumn("checked_at"),
  },
  (t) => [
    index("mail_domain_ws_idx").on(t.workspaceId),
    check("mail_domain_name_lower_ck", sql`${t.name} = lower(${t.name})`),
  ],
);

/** A mail domain Khizana set up in its own DNS zone for one workspace, at the owner's request. */
export const mailDomainProvision = pgTable(
  "mail_domain_provision",
  {
    workspaceId: workspaceFkColumn(),
    name: text("name").primaryKey(),
    zoneId: text("zone_id").notNull(),
    provisionedBy: text("provisioned_by").references(() => user.id, { onDelete: "set null" }),
    provisionedAt: instantColumn("provisioned_at").notNull().defaultNow(),
  },
  (t) => [
    index("mail_domain_provision_ws_idx").on(t.workspaceId),
    check("mail_domain_provision_name_lower_ck", sql`${t.name} = lower(${t.name})`),
  ],
);
