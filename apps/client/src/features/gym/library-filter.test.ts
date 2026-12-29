import { describe, expect, test } from "bun:test";
import { filterExercises, hasName, muscleGroupNames } from "./library-filter";

const CHEST = { id: "c", name: "Chest" };
const LEGS = { id: "l", name: "Legs" };
const EXERCISES = [
  { name: "Bench press", archived: false, muscleGroups: [CHEST] },
  { name: "Leg press", archived: false, muscleGroups: [LEGS] },
  { name: "Old fly", archived: true, muscleGroups: [CHEST] },
];
const ALL = { text: "", muscleGroupId: null, showArchived: false };
const names = (list: readonly { name: string }[]) => list.map((item) => item.name);

describe("library filter", () => {
  test("hides archived exercises unless asked", () => {
    expect(names(filterExercises(EXERCISES, ALL))).toEqual(["Bench press", "Leg press"]);
    expect(filterExercises(EXERCISES, { ...ALL, showArchived: true })).toHaveLength(3);
  });

  test("matches the name or a muscle group name, ignoring case", () => {
    expect(names(filterExercises(EXERCISES, { ...ALL, text: "PRESS" }))).toEqual([
      "Bench press",
      "Leg press",
    ]);
    expect(names(filterExercises(EXERCISES, { ...ALL, text: "chest" }))).toEqual(["Bench press"]);
    expect(filterExercises(EXERCISES, { ...ALL, text: "row" })).toEqual([]);
  });

  test("keeps only the chosen muscle group", () => {
    expect(names(filterExercises(EXERCISES, { ...ALL, muscleGroupId: "l" }))).toEqual([
      "Leg press",
    ]);
    expect(filterExercises(EXERCISES, { ...ALL, muscleGroupId: "missing" })).toEqual([]);
  });

  test("finds a name already taken whatever its case or spacing", () => {
    expect(hasName(["Chest", "Back"], "  chest ")).toBe(true);
    expect(hasName(["Chest"], "Chest day")).toBe(false);
  });
});

describe("muscle group names", () => {
  const exercises = [
    { id: "a", muscleGroups: [{ name: "Chest" }, { name: "Triceps" }] },
    { id: "b", muscleGroups: [{ name: "Shoulders" }, { name: "Chest" }] },
  ];

  test("lists each group once in first-seen order", () => {
    expect(muscleGroupNames(["a", "b"], exercises)).toEqual(["Chest", "Triceps", "Shoulders"]);
  });

  test("skips an exercise the library no longer has", () => {
    expect(muscleGroupNames(["gone", "b"], exercises)).toEqual(["Shoulders", "Chest"]);
    expect(muscleGroupNames([], exercises)).toEqual([]);
  });
});
