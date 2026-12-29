import type {
  ReviewCard,
  ReviewItemKey,
  ReviewLogEntry,
  ReviewRepository,
  ReviewScope,
} from "../application/review-store";

function itemId(key: ReviewItemKey): string {
  return JSON.stringify([key.workspaceId, key.userId, key.app, key.itemKind, key.itemId]);
}

function inScope(scope: ReviewScope, key: ReviewItemKey): boolean {
  return (
    key.workspaceId === scope.workspaceId && key.userId === scope.userId && key.app === scope.app
  );
}

export interface MemoryReviews extends ReviewRepository {
  logsFor(key: ReviewItemKey): readonly ReviewLogEntry[];
}

export function createMemoryReviews(): MemoryReviews {
  const cards = new Map<string, ReviewCard>();
  const logs: ReviewLogEntry[] = [];
  return {
    async find(key) {
      return cards.get(itemId(key)) ?? null;
    },
    async save(card) {
      cards.set(itemId(card), card);
    },
    async appendLog(entry) {
      logs.push(entry);
    },
    async due(scope, now, limit) {
      return [...cards.values()]
        .filter((card) => inScope(scope, card) && card.dueAt <= now)
        .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
        .slice(0, limit);
    },
    async forget(key) {
      const removed = cards.delete(itemId(key));
      for (let i = logs.length - 1; i >= 0; i -= 1) {
        const entry = logs[i];
        if (entry !== undefined && itemId(entry) === itemId(key)) logs.splice(i, 1);
      }
      return removed;
    },
    async reset(scope) {
      let removed = 0;
      for (const [id, card] of cards) {
        if (!inScope(scope, card)) continue;
        cards.delete(id);
        removed += 1;
      }
      for (let i = logs.length - 1; i >= 0; i -= 1) {
        const entry = logs[i];
        if (entry !== undefined && inScope(scope, entry)) logs.splice(i, 1);
      }
      return removed;
    },
    logsFor(key) {
      return logs.filter((entry) => itemId(entry) === itemId(key));
    },
  };
}
