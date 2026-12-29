import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { isReservedWorkspaceSlug, RESERVED_WORKSPACE_SLUGS } from "./constants";

const APP_DIRECTORY = new URL("../../../apps/client/src/app/", import.meta.url);
const DYNAMIC_SEGMENT = /^\[.+\]$/;
const ROUTE_GROUP = /^\(.+\)$/;

function staticTopLevelSegments(): string[] {
  return readdirSync(APP_DIRECTORY, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => !DYNAMIC_SEGMENT.test(name) && !ROUTE_GROUP.test(name));
}

describe("reserved workspace slugs", () => {
  test("cover every static top-level web segment", () => {
    for (const segment of staticTopLevelSegments()) {
      expect(RESERVED_WORKSPACE_SLUGS as readonly string[]).toContain(segment);
    }
  });

  test.each([...RESERVED_WORKSPACE_SLUGS])("%s is reserved in any letter case", (slug) => {
    expect(isReservedWorkspaceSlug(slug)).toBe(true);
    expect(isReservedWorkspaceSlug(slug.toUpperCase())).toBe(true);
  });

  test("an ordinary slug is not reserved", () => {
    expect(isReservedWorkspaceSlug("my-team")).toBe(false);
  });
});
