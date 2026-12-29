import { describe, expect, test } from "bun:test";
import { highlightParts } from "./highlight";

describe("highlight", () => {
  test("every match is marked, keeping the text's own case", () => {
    expect(highlightParts("Work and wikis at work", "WOR")).toEqual([
      { text: "Wor", match: true },
      { text: "k and wikis at ", match: false },
      { text: "wor", match: true },
      { text: "k", match: false },
    ]);
  });

  test("no query, or no match, leaves the text whole", () => {
    expect(highlightParts("Keep", " ")).toEqual([{ text: "Keep", match: false }]);
    expect(highlightParts("Keep", "zz")).toEqual([{ text: "Keep", match: false }]);
  });
});
