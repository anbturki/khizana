import { describe, expect, test } from "bun:test";
import { addTag, draftOf, EMPTY_DRAFT, tagOptions, toggleTag } from "./exercise-draft";

describe("exercise draft", () => {
  test("a new draft starts empty and measured in reps", () => {
    expect(EMPTY_DRAFT.unit).toBe("reps");
    expect(EMPTY_DRAFT.muscleGroups).toEqual([]);
  });

  test("an existing exercise becomes a draft of names, with no pending links", () => {
    const draft = draftOf({
      name: "Plank",
      unit: "time",
      muscleGroups: [{ name: "Core" }],
      machines: [],
      equipment: "Mat",
      howTo: "",
    });
    expect(draft).toMatchObject({ name: "Plank", unit: "time", muscleGroups: ["Core"], links: [] });
  });

  test("a typed tag is added once, trimmed, and a blank one is ignored", () => {
    expect(addTag(["Chest"], " Back ")).toEqual(["Chest", "Back"]);
    expect(addTag(["Chest"], "chest")).toEqual(["Chest"]);
    expect(addTag(["Chest"], "   ")).toEqual(["Chest"]);
  });

  test("toggling turns a tag on and off whatever its case", () => {
    expect(toggleTag(["Chest"], "Back")).toEqual(["Chest", "Back"]);
    expect(toggleTag(["Chest", "Back"], "back")).toEqual(["Chest"]);
  });

  test("chips offer the library's tags plus new ones typed here", () => {
    expect(tagOptions(["Chest", "Back"], ["back", "Calves"])).toEqual(["Chest", "Back", "Calves"]);
  });
});
