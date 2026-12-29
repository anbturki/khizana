import type {
  NewPushSubscription,
  PushSubscriptionRow,
  PushSubscriptionStore,
} from "../core/push-subscriptions";

export interface MemoryPushSubscriptions extends PushSubscriptionStore {
  readonly rows: readonly PushSubscriptionRow[];
}

function created(subscription: NewPushSubscription): PushSubscriptionRow {
  return {
    ...subscription,
    id: crypto.randomUUID(),
    createdAt: new Date(),
    lastSuccessAt: null,
    failureCount: 0,
  };
}

/** Subscriptions in a list, with the Postgres store's ownership rules. */
export function createMemoryPushSubscriptions(
  initial: readonly NewPushSubscription[] = [],
): MemoryPushSubscriptions {
  let rows: PushSubscriptionRow[] = initial.map(created);

  function ownedBy(row: PushSubscriptionRow, workspaceId: string, userId: string): boolean {
    return row.workspaceId === workspaceId && row.userId === userId;
  }

  function update(id: string, change: (row: PushSubscriptionRow) => PushSubscriptionRow): void {
    rows = rows.map((row) => (row.id === id ? change(row) : row));
  }

  return {
    get rows() {
      return [...rows];
    },
    async save(subscription: NewPushSubscription) {
      const existing = rows.find((row) => row.endpoint === subscription.endpoint);
      if (existing === undefined) {
        const row = created(subscription);
        rows.push(row);
        return row;
      }
      if (!ownedBy(existing, subscription.workspaceId, subscription.userId)) return null;
      const saved = { ...existing, ...subscription, failureCount: 0 };
      update(existing.id, () => saved);
      return saved;
    },
    async listFor(workspaceId, userId) {
      return rows.filter((row) => ownedBy(row, workspaceId, userId));
    },
    async removeOwn(workspaceId, userId, id) {
      const before = rows.length;
      rows = rows.filter((row) => !(row.id === id && ownedBy(row, workspaceId, userId)));
      return rows.length < before;
    },
    async remove(id) {
      rows = rows.filter((row) => row.id !== id);
    },
    async recordSuccess(id, at) {
      update(id, (row) => ({ ...row, lastSuccessAt: at, failureCount: 0 }));
    },
    async recordFailure(id) {
      update(id, (row) => ({ ...row, failureCount: row.failureCount + 1 }));
    },
  };
}
