import type { StoredWidget, WidgetRepository } from "../application/widget-store";

function byPosition(a: StoredWidget, b: StoredWidget): number {
  return a.position - b.position || a.id.localeCompare(b.id);
}

function homeKey(workspaceId: string, memberId: string): string {
  return `${workspaceId}/${memberId}`;
}

export interface MemoryWidgets extends WidgetRepository {
  /** Every layout lock taken, in order, as `workspace/member`. */
  readonly locks: readonly string[];
}

interface MemberHome {
  readonly workspaceId: string;
  readonly userId: string;
}

/** `initializedHomes` start past their first visit: they hold what the test puts there. */
export function createMemoryWidgets(
  now: () => Date = () => new Date(),
  initializedHomes: readonly MemberHome[] = [],
): MemoryWidgets {
  const rows = new Map<string, StoredWidget>();
  const initialized = new Set(
    initializedHomes.map((home) => homeKey(home.workspaceId, home.userId)),
  );
  const locks: string[] = [];

  function owned(workspaceId: string, memberId: string, id: string): StoredWidget | undefined {
    const row = rows.get(id);
    if (row?.workspaceId !== workspaceId || row.memberId !== memberId) return undefined;
    return row;
  }

  return {
    locks,

    async lockLayout(workspaceId, memberId) {
      locks.push(homeKey(workspaceId, memberId));
    },

    async isInitialized(workspaceId, memberId) {
      return initialized.has(homeKey(workspaceId, memberId));
    },

    async markInitialized(workspaceId, memberId) {
      const key = homeKey(workspaceId, memberId);
      if (initialized.has(key)) throw new Error(`home_layout already marks ${key}`);
      initialized.add(key);
    },

    async listLayout(workspaceId, memberId) {
      return [...rows.values()]
        .filter((row) => row.workspaceId === workspaceId && row.memberId === memberId)
        .sort(byPosition);
    },

    async insertWidgets(widgets) {
      const createdAt = now();
      for (const widget of widgets) rows.set(widget.id, { ...widget, createdAt });
    },

    async setSize(workspaceId, memberId, id, size) {
      const row = owned(workspaceId, memberId, id);
      if (row !== undefined) rows.set(id, { ...row, size });
    },

    async place(workspaceId, memberId, placements) {
      for (const { id, position } of placements) {
        const row = owned(workspaceId, memberId, id);
        if (row !== undefined) rows.set(id, { ...row, position });
      }
    },

    async deleteWidgets(workspaceId, memberId, ids) {
      for (const id of ids) {
        if (owned(workspaceId, memberId, id) !== undefined) rows.delete(id);
      }
    },
  };
}
