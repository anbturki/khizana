import { HOST_CARDS, WIDGET_KIND, type WidgetSize } from "@khizana/shared/host";
import type { NewHomeWidget } from "./widgets-api";

/** Columns a size spans: two on a phone, four from `md`; large always takes the whole row. */
export const SIZE_SPANS = {
  s: "col-span-1",
  m: "col-span-2",
  l: "col-span-2 md:col-span-4",
} as const satisfies Record<WidgetSize, string>;

/** Today's fixed home as widgets, for a member who wants it back; never added on its own. */
export const CLASSIC_HOME: readonly NewHomeWidget[] = HOST_CARDS.map((card) => ({
  source: { kind: WIDGET_KIND.hostCard, card },
}));

export const MOVE_STEPS = { earlier: -1, later: 1 } as const;
export type MoveDirection = keyof typeof MOVE_STEPS;

/** The position one step away, or null at either end. */
export function stepPosition(position: number, count: number, direction: MoveDirection) {
  const next = position + MOVE_STEPS[direction];
  if (next < 0 || next >= count) return null;
  return next;
}

/** Stable keys for an app's list items, which carry no id: the title, numbered when repeated. */
export function keyedByTitle<T extends { readonly title: string }>(items: readonly T[]) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const count = (seen.get(item.title) ?? 0) + 1;
    seen.set(item.title, count);
    return { key: `${item.title}#${count}`, item };
  });
}
