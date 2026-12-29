import { describe, expect, test } from "bun:test";
import { openBundledApp } from "./bundled-opener";

describe("bundled app opener", () => {
  test("opens a bundled app on its own page, and nothing else", () => {
    expect(openBundledApp("home", "client-call-practice")).toBe("/home/a/client-call-practice");
    expect(openBundledApp("home", "gym")).toBe("/home/a/gym");
    expect(openBundledApp("home", "fixture")).toBeNull();
  });
});
