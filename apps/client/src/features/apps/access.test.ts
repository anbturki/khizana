import { describe, expect, test } from "bun:test";
import { accessLevel } from "./access";

describe("access level", () => {
  test("editors and owners read and write; viewers only read", () => {
    expect(accessLevel("owner")).toBe("read_write");
    expect(accessLevel("editor")).toBe("read_write");
    expect(accessLevel("viewer")).toBe("read");
  });
});
