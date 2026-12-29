export interface LoggedSet {
  readonly reps: number | null;
  readonly seconds: number | null;
  readonly weight: number | null;
}

export interface SetGroup extends LoggedSet {
  readonly count: number;
}

function sameSet(a: LoggedSet, b: LoggedSet): boolean {
  return a.reps === b.reps && a.seconds === b.seconds && a.weight === b.weight;
}

/** Runs of identical sets in logged order, so "3 x 10 at 22 kg" reads as one group. */
export function groupSets(sets: readonly LoggedSet[]): SetGroup[] {
  const groups: SetGroup[] = [];
  for (const set of sets) {
    const last = groups.at(-1);
    if (last !== undefined && sameSet(last, set)) {
      groups[groups.length - 1] = { ...last, count: last.count + 1 };
      continue;
    }
    groups.push({ reps: set.reps, seconds: set.seconds, weight: set.weight, count: 1 });
  }
  return groups;
}
