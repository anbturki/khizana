import { describe, expect, test } from "bun:test";
import { createReviewHarness } from "../../../review-scheduling/testing/review-harness";
import { createReviewTools, REVIEW_TOOL_NAMES } from "./review-tools";

describe("review tools", () => {
  const tools = createReviewTools({ reviews: createReviewHarness().useCases });

  test("exposes the four named tools, writes open to every member", () => {
    expect(tools.map((tool) => tool.descriptor.name).sort()).toEqual(
      Object.values(REVIEW_TOOL_NAMES).sort(),
    );
    const writes = tools.filter((tool) => tool.access === "write");
    expect(writes).toHaveLength(3);
    expect(writes.every((tool) => tool.minRole === "viewer")).toBe(true);
  });

  test("the reset tool is destructive and requires an explicit confirmation", () => {
    const reset = tools.find((tool) => tool.descriptor.name === REVIEW_TOOL_NAMES.reset);
    expect(reset?.descriptor.annotations.destructive).toBe(true);
    expect(reset?.descriptor.input.safeParse({ app: "practice" }).success).toBe(false);
    expect(reset?.descriptor.input.safeParse({ app: "practice", confirm: true }).success).toBe(
      true,
    );
  });
});
