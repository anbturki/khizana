"use client";

import { PAGE_RESOURCE_KIND } from "@khizana/shared/host";
import { useSpaces, useSpaceTrees } from "@/features/pages/hooks";
import type { ActivityItem } from "./api";

// The kind the api records a space under (apps/backend/src/modules/pages/application/page-rules.ts).
export const SPACE_TARGET_KIND = "space";

export interface TargetName {
  readonly title: string;
  /** The space a page sits in; null for a space itself. */
  readonly spaceName: string | null;
}

/**
 * Names for the pages and spaces activity points at, read from the spaces' trees the Pages home
 * also caches. The feed carries only ids; a page in the trash or gone has no name here.
 */
export function useTargetNames(workspaceId: string): (item: ActivityItem) => TargetName | null {
  const spaces = useSpaces(workspaceId);
  const list = spaces.data?.data ?? [];
  const trees = useSpaceTrees(
    workspaceId,
    list.map((space) => space.id),
  );
  const names = new Map<string, TargetName>();
  list.forEach((space, index) => {
    names.set(`${SPACE_TARGET_KIND}:${space.id}`, { title: space.name, spaceName: null });
    for (const page of trees[index]?.data?.data ?? []) {
      names.set(`${PAGE_RESOURCE_KIND}:${page.id}`, { title: page.title, spaceName: space.name });
    }
  });
  return (item) => {
    if (item.target === null) return null;
    return names.get(`${item.target.kind}:${item.target.id}`) ?? null;
  };
}
