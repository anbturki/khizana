import { primaryId, timestamps } from "@anbase/db";
import { PUSH_SUBSCRIPTION_LIMITS } from "@khizana/shared/host";
import { check, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { atMostChars, instantColumn, workspaceFkColumn } from "./host-columns";

/** One browser's Web Push subscription, for the workspace it was created in. */
export const pushSubscription = pgTable(
  "push_subscription",
  {
    id: primaryId(),
    workspaceId: workspaceFkColumn(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    expirationTime: instantColumn("expiration_time"),
    userAgent: text("user_agent"),
    createdAt: timestamps.createdAt,
    lastSuccessAt: instantColumn("last_success_at"),
    failureCount: integer("failure_count").notNull().default(0),
  },
  (t) => [
    uniqueIndex("push_subscription_endpoint_uq").on(t.endpoint),
    index("push_subscription_member_idx").on(t.workspaceId, t.userId),
    check(
      "push_subscription_endpoint_ck",
      atMostChars(t.endpoint, PUSH_SUBSCRIPTION_LIMITS.endpointChars),
    ),
    check(
      "push_subscription_user_agent_ck",
      atMostChars(t.userAgent, PUSH_SUBSCRIPTION_LIMITS.userAgentChars),
    ),
  ],
);
