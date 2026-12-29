import { describe, expect, test } from "bun:test";
import {
  parseCount,
  parseWeight,
  readMeasure,
  readTarget,
  startingMeasure,
  targetText,
  unitOfTarget,
} from "./measure";

describe("measure input", () => {
  test("a count is a whole number inside its bounds", () => {
    expect(parseCount(" 8 ", 1000)).toBe(8);
    expect(parseCount("0", 1000)).toBeNull();
    expect(parseCount("1001", 1000)).toBeNull();
    expect(parseCount("8.5", 1000)).toBeNull();
    expect(parseCount("eight", 1000)).toBeNull();
    expect(parseCount("", 1000)).toBeNull();
  });

  test("a weight takes a decimal point or comma, zero included", () => {
    expect(parseWeight("22.5")).toBe(22.5);
    expect(parseWeight("22,5")).toBe(22.5);
    expect(parseWeight("0")).toBe(0);
    expect(parseWeight("-5")).toBeNull();
    expect(parseWeight("2001")).toBeNull();
    expect(parseWeight("heavy")).toBeNull();
  });

  test("a reps set sends reps, a timed set sends seconds, and an empty weight sends none", () => {
    expect(readMeasure("reps", { amount: "8", weight: "40" })).toEqual({ reps: 8, weight: 40 });
    expect(readMeasure("time", { amount: "30", weight: "" })).toEqual({
      seconds: 30,
      weight: undefined,
    });
  });

  test("an invalid amount or weight rejects the whole set", () => {
    expect(readMeasure("reps", { amount: "", weight: "40" })).toBeNull();
    expect(readMeasure("reps", { amount: "8", weight: "lots" })).toBeNull();
    expect(readMeasure("time", { amount: "86401", weight: "" })).toBeNull();
  });

  test("a plan target needs valid sets as well", () => {
    expect(readTarget("reps", { sets: "3", amount: "10", weight: "22" })).toEqual({
      sets: 3,
      reps: 10,
      weight: 22,
    });
    expect(readTarget("reps", { sets: "0", amount: "10", weight: "" })).toBeNull();
    expect(readTarget("reps", { sets: "51", amount: "10", weight: "" })).toBeNull();
  });

  test("a new item starts with the unit's own amount, and a target round-trips to text", () => {
    expect(startingMeasure("reps")).toEqual({ reps: 10 });
    expect(startingMeasure("time")).toEqual({ seconds: 30 });
    expect(targetText({ sets: 2, reps: null, seconds: 45, weight: null })).toEqual({
      sets: "2",
      amount: "45",
      weight: "",
    });
  });

  test("a target names its unit by which amount it holds", () => {
    expect(unitOfTarget({ sets: 3, reps: 8, seconds: null, weight: 40 })).toBe("reps");
    expect(unitOfTarget({ sets: 2, reps: null, seconds: 30, weight: null })).toBe("time");
  });
});
