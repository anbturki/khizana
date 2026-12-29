import type { MoveDirection } from "./widget-layout";

/** Where focus goes after a layout change, so a keyboard user keeps their place. */
export type FocusRequest =
  | { readonly widgetId: string; readonly direction: MoveDirection | null }
  | { readonly addWidget: true };

/** After a removal: the widget that took its place, else the one before, else Add widget. */
export function focusAfterRemoval(ids: readonly string[], removedId: string): FocusRequest {
  const index = ids.indexOf(removedId);
  const neighbour = ids[index + 1] ?? ids[index - 1];
  if (neighbour === undefined) return { addWidget: true };
  return { widgetId: neighbour, direction: null };
}
