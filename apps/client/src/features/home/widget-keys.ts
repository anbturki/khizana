import { createQueryKeyFactory } from "@anbase/query";

/** Everything home shows: invalidating `all` refreshes the layout, the gallery and the content. */
export const homeWidgetKeys = createQueryKeyFactory("home-widgets");

export function layoutKey(workspaceId: string) {
  return homeWidgetKeys.detail(workspaceId);
}
