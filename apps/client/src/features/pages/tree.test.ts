import { describe, expect, test } from "bun:test";
import { DEFAULT_PAGE_KIND } from "@khizana/shared/host";
import type { PageTreeItem } from "./api";
import { treeMoves } from "./tree";

function item(id: string, parentId: string | null, position: number): PageTreeItem {
  return {
    id,
    spaceId: "s",
    parentId,
    position,
    title: id,
    icon: null,
    kind: DEFAULT_PAGE_KIND,
    archivedAt: null,
    updatedAt: "2026-11-09T10:00:00.000Z",
  };
}

// root
//   a
//     a1
//   b
const ITEMS = [
  item("root", null, 0),
  item("a", "root", 0),
  item("a1", "a", 0),
  item("b", "root", 1),
];

describe("treeMoves", () => {
  test("a middle page can go up into its parent's list, but not past the first slot", () => {
    expect(treeMoves(ITEMS, "b")).toEqual({
      up: { parentId: "root", position: 0 },
      down: null,
      indent: { parentId: "a" },
      outdent: null,
    });
  });

  test("a nested page steps out to just after its old parent", () => {
    expect(treeMoves(ITEMS, "a1")).toEqual({
      up: null,
      down: null,
      indent: null,
      outdent: { parentId: "root", position: 1 },
    });
  });

  test("the first page can only go down", () => {
    expect(treeMoves(ITEMS, "a")).toEqual({
      up: null,
      down: { parentId: "root", position: 1 },
      indent: null,
      outdent: null,
    });
  });

  test("the root page and an unknown page cannot move", () => {
    const none = { up: null, down: null, indent: null, outdent: null };
    expect(treeMoves(ITEMS, "root")).toEqual(none);
    expect(treeMoves(ITEMS, "zzz")).toEqual(none);
  });
});
