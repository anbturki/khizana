import type { PageMove, PageTreeItem } from "./api";

export type ChildrenOf = ReadonlyMap<string, readonly PageTreeItem[]>;

export const TREE_MOVES = ["up", "down", "indent", "outdent"] as const;
export type TreeMove = (typeof TREE_MOVES)[number];
export type TreeMoves = Record<TreeMove, PageMove | null>;

const NO_MOVES: TreeMoves = { up: null, down: null, indent: null, outdent: null };

/** Each page's children in position order, keyed by the parent's id. */
export function childrenByParent(items: readonly PageTreeItem[]): ChildrenOf {
  const children = new Map<string, PageTreeItem[]>();
  for (const item of items) {
    if (item.parentId === null) continue;
    children.set(item.parentId, [...(children.get(item.parentId) ?? []), item]);
  }
  for (const list of children.values()) list.sort((a, b) => a.position - b.position);
  return children;
}

interface Place {
  readonly parentId: string;
  readonly siblings: readonly PageTreeItem[];
  readonly index: number;
}

function placeOf(childrenOf: ChildrenOf, parentId: string, pageId: string): Place {
  const siblings = childrenOf.get(parentId) ?? [];
  return { parentId, siblings, index: siblings.findIndex((item) => item.id === pageId) };
}

function stepUp(place: Place): PageMove | null {
  if (place.index <= 0) return null;
  return { parentId: place.parentId, position: place.index - 1 };
}

function stepDown(place: Place): PageMove | null {
  if (place.index >= place.siblings.length - 1) return null;
  return { parentId: place.parentId, position: place.index + 1 };
}

function indentUnderPrevious(place: Place): PageMove | null {
  const previous = place.siblings[place.index - 1];
  if (previous === undefined) return null;
  return { parentId: previous.id };
}

/** Lands right after its old parent, one level up. */
function outdentPastParent(items: readonly PageTreeItem[], childrenOf: ChildrenOf, place: Place) {
  const parent = items.find((item) => item.id === place.parentId);
  if (parent === undefined || parent.parentId === null) return null;
  const parentPlace = placeOf(childrenOf, parent.parentId, parent.id);
  return { parentId: parent.parentId, position: parentPlace.index + 1 };
}

/**
 * The move request for each way a page can step through the tree, or null where that step is
 * impossible: the first page cannot go up, a top-level page cannot go out.
 */
export function treeMoves(items: readonly PageTreeItem[], pageId: string): TreeMoves {
  const page = items.find((item) => item.id === pageId);
  if (page === undefined || page.parentId === null) return NO_MOVES;
  const childrenOf = childrenByParent(items);
  const place = placeOf(childrenOf, page.parentId, pageId);
  return {
    up: stepUp(place),
    down: stepDown(place),
    indent: indentUnderPrevious(place),
    outdent: outdentPastParent(items, childrenOf, place),
  };
}
