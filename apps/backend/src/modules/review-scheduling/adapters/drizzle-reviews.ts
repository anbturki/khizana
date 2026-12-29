import { type HostDbExecutor, reviewCard, reviewLog } from "@khizana/db/host";
import { and, asc, eq, lte } from "drizzle-orm";
import { z } from "zod";
import type {
  ReviewCard,
  ReviewItemKey,
  ReviewRepository,
  ReviewScope,
} from "../application/review-store";

function scopeMatch(scope: ReviewScope) {
  return and(
    eq(reviewCard.workspaceId, scope.workspaceId),
    eq(reviewCard.userId, scope.userId),
    eq(reviewCard.app, scope.app),
  );
}

function itemMatch(key: ReviewItemKey) {
  return and(
    scopeMatch(key),
    eq(reviewCard.itemKind, key.itemKind),
    eq(reviewCard.itemId, key.itemId),
  );
}

function logItemMatch(key: ReviewItemKey) {
  return and(
    eq(reviewLog.workspaceId, key.workspaceId),
    eq(reviewLog.userId, key.userId),
    eq(reviewLog.app, key.app),
    eq(reviewLog.itemKind, key.itemKind),
    eq(reviewLog.itemId, key.itemId),
  );
}

function toCard(row: typeof reviewCard.$inferSelect): ReviewCard {
  const { createdAt: _created, updatedAt: _updated, ...card } = row;
  return { ...card, state: z.json().parse(card.state) };
}

export function createDrizzleReviews(exec: HostDbExecutor): ReviewRepository {
  return {
    async find(key) {
      const [row] = await exec.select().from(reviewCard).where(itemMatch(key)).limit(1);
      return row ? toCard(row) : null;
    },

    async save(card) {
      const { workspaceId, userId, app, itemKind, itemId, ...fields } = card;
      await exec
        .insert(reviewCard)
        .values(card)
        .onConflictDoUpdate({
          target: [
            reviewCard.workspaceId,
            reviewCard.userId,
            reviewCard.app,
            reviewCard.itemKind,
            reviewCard.itemId,
          ],
          set: { ...fields, updatedAt: new Date() },
        });
    },

    async appendLog(entry) {
      await exec.insert(reviewLog).values(entry);
    },

    async due(scope, now, limit) {
      const rows = await exec
        .select()
        .from(reviewCard)
        .where(and(scopeMatch(scope), lte(reviewCard.dueAt, now)))
        .orderBy(asc(reviewCard.dueAt))
        .limit(limit);
      return rows.map(toCard);
    },

    async forget(key) {
      await exec.delete(reviewLog).where(logItemMatch(key));
      const rows = await exec
        .delete(reviewCard)
        .where(itemMatch(key))
        .returning({ itemId: reviewCard.itemId });
      return rows.length === 1;
    },

    async reset(scope) {
      await exec
        .delete(reviewLog)
        .where(
          and(
            eq(reviewLog.workspaceId, scope.workspaceId),
            eq(reviewLog.userId, scope.userId),
            eq(reviewLog.app, scope.app),
          ),
        );
      const rows = await exec
        .delete(reviewCard)
        .where(scopeMatch(scope))
        .returning({ itemId: reviewCard.itemId });
      return rows.length;
    },
  };
}
