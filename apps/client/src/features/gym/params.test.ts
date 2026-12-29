import { describe, expect, test } from "bun:test";
import {
  GYM_PARAMS,
  gymHref,
  readExerciseForm,
  readId,
  readLibraryKind,
  readSearch,
  readSection,
  readView,
  readWeekday,
} from "./params";

const ID = "0123456789abcdef";
const at = (query: string) => new URLSearchParams(query);

describe("gym url params", () => {
  test("a known view, kind, day and section are read as typed", () => {
    expect(readView(at("view=planner"))).toBe("planner");
    expect(readLibraryKind(at("kind=muscle-groups"))).toBe("muscle-groups");
    expect(readWeekday(at("day=friday"))).toBe("friday");
    expect(readSection(at("section=cooldown"))).toBe("cooldown");
  });

  test("an unknown or missing value falls back instead of failing", () => {
    expect(readView(at("view=admin"))).toBe("today");
    expect(readView(at(""))).toBe("today");
    expect(readLibraryKind(at("kind=plans"))).toBe("exercises");
    expect(readWeekday(at("day=funday"))).toBeNull();
    expect(readSection(at("section=stretch"))).toBe("main");
  });

  test("an id is read only when it has the record id shape", () => {
    expect(readId(at(`exercise=${ID}`), GYM_PARAMS.exercise)).toBe(ID);
    expect(readId(at("exercise=../etc"), GYM_PARAMS.exercise)).toBeNull();
    expect(readId(at(`exercise=${ID.toUpperCase()}`), GYM_PARAMS.exercise)).toBeNull();
    expect(readId(at(""), GYM_PARAMS.exercise)).toBeNull();
  });

  test("the exercise form opens empty, on an exercise, or not at all", () => {
    expect(readExerciseForm(at("exercise-form"))).toEqual({ exerciseId: null });
    expect(readExerciseForm(at(`exercise-form=${ID}`))).toEqual({ exerciseId: ID });
    expect(readExerciseForm(at("exercise-form=nope"))).toBeNull();
    expect(readExerciseForm(at(""))).toBeNull();
  });

  test("search text is capped at the longest name", () => {
    expect(readSearch(at("q=bench"))).toBe("bench");
    expect(readSearch(at(`q=${"x".repeat(500)}`))).toHaveLength(120);
    expect(readSearch(at(""))).toBe("");
  });

  test("links keep today bare and carry the other views' params", () => {
    expect(gymHref("/home/a/gym", "today")).toBe("/home/a/gym");
    expect(gymHref("/home/a/gym", "planner", { [GYM_PARAMS.day]: "monday" })).toBe(
      "/home/a/gym?view=planner&day=monday",
    );
  });
});
