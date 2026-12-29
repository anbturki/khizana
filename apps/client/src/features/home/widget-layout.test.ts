import { describe, expect, test } from "bun:test";
import { HOST_CARDS } from "@khizana/shared/host";
import { CLASSIC_HOME, keyedByTitle, stepPosition } from "./widget-layout";

describe("widget layout", () => {
  test("a step stops at either end", () => {
    expect(stepPosition(0, 3, "earlier")).toBeNull();
    expect(stepPosition(0, 3, "later")).toBe(1);
    expect(stepPosition(2, 3, "later")).toBeNull();
    expect(stepPosition(2, 3, "earlier")).toBe(1);
  });

  test("the classic home is every host card, in order", () => {
    expect(CLASSIC_HOME.map((widget) => widget.source)).toEqual(
      HOST_CARDS.map((card) => ({ kind: "host_card", card })),
    );
  });

  test("repeated titles still get distinct keys", () => {
    const keys = keyedByTitle([{ title: "a" }, { title: "b" }, { title: "a" }]).map((k) => k.key);
    expect(keys).toEqual(["a#1", "b#1", "a#2"]);
  });
});
