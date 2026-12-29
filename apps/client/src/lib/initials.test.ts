import { describe, expect, test } from "bun:test";
import { initials } from "./initials";

describe("initials", () => {
  test("the first letters of the leading words, uppercased", () => {
    expect(initials("sam rivers", 2)).toBe("SR");
    expect(initials("Personal workspace", 1)).toBe("P");
  });

  test("extra spaces and an empty name are harmless", () => {
    expect(initials("  Sam   Rivers  Jr ", 2)).toBe("SR");
    expect(initials("", 2)).toBe("");
  });

  test("a letter outside the basic plane stays whole", () => {
    expect(initials("علي تركي", 2)).toBe("عت");
    expect(initials("😀 Team", 1)).toBe("😀");
  });
});
