import { describe, expect, test } from "bun:test";
import { groupSets } from "./set-groups";

const set = (reps: number, weight: number | null) => ({ reps, seconds: null, weight });

describe("set groups", () => {
  test("folds identical consecutive sets into one group", () => {
    expect(groupSets([set(10, 22), set(10, 22), set(10, 22)])).toEqual([
      { reps: 10, seconds: null, weight: 22, count: 3 },
    ]);
  });

  test("starts a new group when anything changes, even back to an earlier value", () => {
    expect(groupSets([set(10, 22), set(9, 22), set(10, 22)]).map((group) => group.count)).toEqual([
      1, 1, 1,
    ]);
    expect(groupSets([set(10, 22), set(10, null)])).toHaveLength(2);
  });

  test("no sets, no groups", () => {
    expect(groupSets([])).toEqual([]);
  });
});
