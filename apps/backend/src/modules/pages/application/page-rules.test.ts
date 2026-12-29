import { describe, expect, test } from "bun:test";
import { DEFAULT_PAGE_KIND } from "@khizana/shared/host";
import { subtree } from "./page-rules";
import type { PageNode } from "./page-store";

function node(id: string, parentId: string | null): PageNode {
  return {
    id,
    spaceId: "s",
    parentId,
    position: 0,
    title: id,
    icon: null,
    kind: DEFAULT_PAGE_KIND,
    deletedAt: null,
    createdBy: "u",
    updatedBy: "u",
    createdAgent: null,
    updatedAgent: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

describe("subtree", () => {
  test("walks a page and everything below it, parents first", () => {
    const nodes = [node("r", null), node("a", "r"), node("a1", "a"), node("b", "r")];
    expect(subtree(nodes, "a").map((n) => n.id)).toEqual(["a", "a1"]);
  });

  test("ends on a cycle that a race left in the tree, listing each page once", () => {
    const nodes = [node("a", "b"), node("b", "a"), node("c", "b")];
    expect(subtree(nodes, "a").map((n) => n.id)).toEqual(["a", "b", "c"]);
  });
});
