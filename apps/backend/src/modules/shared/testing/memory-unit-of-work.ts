import type { UnitOfWork } from "../unit-of-work";

export interface MemoryTransaction {
  /** Runs only if the unit of work completes, which stands in for commit. */
  onCommit(effect: () => void): void;
}

export interface MemoryUnitOfWork<S> extends UnitOfWork<S> {
  readonly committed: number;
  readonly rolledBack: number;
}

export function createMemoryUnitOfWork<S>(
  buildScope: (tx: MemoryTransaction) => S,
): MemoryUnitOfWork<S> {
  let committed = 0;
  let rolledBack = 0;
  return {
    get committed() {
      return committed;
    },
    get rolledBack() {
      return rolledBack;
    },
    async run(work) {
      const effects: Array<() => void> = [];
      const scope = buildScope({ onCommit: (effect) => effects.push(effect) });
      try {
        const value = await work(scope);
        for (const effect of effects) effect();
        committed += 1;
        return value;
      } catch (error) {
        rolledBack += 1;
        throw error;
      }
    },
  };
}
