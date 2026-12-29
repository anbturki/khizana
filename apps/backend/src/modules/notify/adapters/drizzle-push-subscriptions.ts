import { type HostDbExecutor, pushSubscription } from "@khizana/db/host";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type {
  NewPushSubscription,
  PushSubscriptionRow,
  PushSubscriptionStore,
} from "../core/push-subscriptions";

type StoredSubscription = typeof pushSubscription.$inferSelect;

const storedId = z.guid();

function toRow(stored: StoredSubscription): PushSubscriptionRow {
  return {
    id: stored.id,
    workspaceId: stored.workspaceId,
    userId: stored.userId,
    endpoint: stored.endpoint,
    p256dh: stored.p256dh,
    auth: stored.auth,
    expirationTime: stored.expirationTime,
    userAgent: stored.userAgent,
    createdAt: stored.createdAt,
    lastSuccessAt: stored.lastSuccessAt,
    failureCount: stored.failureCount,
  };
}

function ownedBy(workspaceId: string, userId: string) {
  return and(eq(pushSubscription.workspaceId, workspaceId), eq(pushSubscription.userId, userId));
}

export function createDrizzlePushSubscriptions(exec: HostDbExecutor): PushSubscriptionStore {
  return {
    async save(subscription: NewPushSubscription) {
      const [saved] = await exec
        .insert(pushSubscription)
        .values(subscription)
        .onConflictDoUpdate({
          target: pushSubscription.endpoint,
          set: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
            expirationTime: subscription.expirationTime,
            userAgent: subscription.userAgent,
            failureCount: 0,
          },
          setWhere: ownedBy(subscription.workspaceId, subscription.userId),
        })
        .returning();
      return saved === undefined ? null : toRow(saved);
    },

    async listFor(workspaceId, userId) {
      const rows = await exec
        .select()
        .from(pushSubscription)
        .where(ownedBy(workspaceId, userId))
        .orderBy(asc(pushSubscription.createdAt), asc(pushSubscription.id));
      return rows.map(toRow);
    },

    async removeOwn(workspaceId, userId, id) {
      if (!storedId.safeParse(id).success) return false;
      const removed = await exec
        .delete(pushSubscription)
        .where(and(ownedBy(workspaceId, userId), eq(pushSubscription.id, id)))
        .returning({ id: pushSubscription.id });
      return removed.length > 0;
    },

    async remove(id) {
      await exec.delete(pushSubscription).where(eq(pushSubscription.id, id));
    },

    async recordSuccess(id, at) {
      await exec
        .update(pushSubscription)
        .set({ lastSuccessAt: at, failureCount: 0 })
        .where(eq(pushSubscription.id, id));
    },

    async recordFailure(id) {
      await exec
        .update(pushSubscription)
        .set({ failureCount: sql`${pushSubscription.failureCount} + 1` })
        .where(eq(pushSubscription.id, id));
    },
  };
}
