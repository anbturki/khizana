"use client";

import { createQueryKeyFactory } from "@anbase/query";
import { keepPreviousData, useQueries, useQueryClient } from "@tanstack/react-query";
import { homeWidgetKeys } from "@/features/home/widget-keys";
import { unwrapPort, useApiMutation, useApiQuery } from "@/lib/query";
import {
  type Backlink,
  type NewPage,
  type PageDetail,
  type PageMove,
  type PageTreeItem,
  type PageVersion,
  pagesApi,
  type Space,
  type SpaceSettings,
} from "./api";

export const pageKeys = createQueryKeyFactory("pages");
export const spaceKeys = createQueryKeyFactory("spaces");
const trashKeys = createQueryKeyFactory("page-trash");
const pinKeys = createQueryKeyFactory("space-pins");
const BACKLINKS = "backlinks";
const VERSIONS = "versions";

/** A change to the tree reaches every list that shows pages or spaces. */
const TREE_KEYS = [pageKeys.all, spaceKeys.all, trashKeys.all, pinKeys.all, homeWidgetKeys.all];

interface DataList<T> {
  readonly data: readonly T[];
}

export interface PinChange {
  readonly spaceId: string;
  readonly pinned: boolean;
}

export interface PageMoveRequest {
  readonly pageId: string;
  readonly move: PageMove;
}

export function treeKey(workspaceId: string, spaceId: string) {
  return pageKeys.list({ workspaceId, spaceId });
}

export function useSpaces(workspaceId: string) {
  return useApiQuery<DataList<Space>>({
    queryKey: spaceKeys.list({ workspaceId }),
    queryFn: () => pagesApi.spaces(workspaceId),
  });
}

export function useCreateSpace(workspaceId: string) {
  return useApiMutation<Space, string>({
    mutationFn: (name) => pagesApi.createSpace(workspaceId, name),
    invalidateKeys: [spaceKeys.list({ workspaceId }), homeWidgetKeys.all],
  });
}

export function useUpdateSpace(workspaceId: string, spaceId: string) {
  return useApiMutation<Space, SpaceSettings>({
    mutationFn: (settings) => pagesApi.updateSpace(workspaceId, spaceId, settings),
    invalidateKeys: [spaceKeys.all, pinKeys.all, homeWidgetKeys.all],
  });
}

/** Moves the space's whole tree to the trash, where it can be restored. */
export function useDeleteSpace(workspaceId: string) {
  return useApiMutation<Space, string>({
    mutationFn: (spaceId) => pagesApi.deleteSpace(workspaceId, spaceId),
    invalidateKeys: TREE_KEYS,
  });
}

export function usePageTree(workspaceId: string, spaceId: string) {
  return useApiQuery<DataList<PageTreeItem>>({
    queryKey: treeKey(workspaceId, spaceId),
    queryFn: () => pagesApi.tree(workspaceId, spaceId),
    placeholderData: keepPreviousData,
  });
}

/** Every listed space's tree at once, sharing the cache entry each space's own tree reads. */
export function useSpaceTrees(workspaceId: string, spaceIds: readonly string[]) {
  return useQueries({
    queries: spaceIds.map((spaceId) => ({
      queryKey: treeKey(workspaceId, spaceId),
      queryFn: async () =>
        unwrapPort.unwrap<DataList<PageTreeItem>>(await pagesApi.tree(workspaceId, spaceId)),
    })),
  });
}

/** Moving to another page keeps the last one on screen until the next arrives, never a blank. */
export function usePage(workspaceId: string, pageId: string) {
  return useApiQuery<PageDetail>({
    queryKey: pageKeys.detail(pageId),
    queryFn: () => pagesApi.page(workspaceId, pageId),
    placeholderData: keepPreviousData,
  });
}

/** Warms a page's cache entry, so opening it paints at once. */
export function usePrefetchPage(workspaceId: string) {
  const queryClient = useQueryClient();
  return (pageId: string) => {
    void queryClient.prefetchQuery({
      queryKey: pageKeys.detail(pageId),
      queryFn: async () => unwrapPort.unwrap<PageDetail>(await pagesApi.page(workspaceId, pageId)),
    });
  };
}

export function useCreatePage(workspaceId: string, spaceId: string) {
  const queryClient = useQueryClient();
  return useApiMutation<PageDetail, NewPage>({
    mutationFn: (page) => pagesApi.createPage(workspaceId, page),
    invalidateKeys: [treeKey(workspaceId, spaceId)],
    onSuccess: (page) => queryClient.setQueryData(pageKeys.detail(page.id), page),
  });
}

export function useRenamePage(workspaceId: string, page: PageDetail) {
  return useApiMutation<PageDetail, string>({
    mutationFn: (title) => pagesApi.update(workspaceId, page.id, { title }),
    invalidateKeys: [treeKey(workspaceId, page.spaceId)],
  });
}

export function useMovePage(workspaceId: string) {
  return useApiMutation<PageDetail, PageMoveRequest>({
    mutationFn: ({ pageId, move }) => pagesApi.move(workspaceId, pageId, move),
    invalidateKeys: TREE_KEYS,
  });
}

export function useArchivePage(workspaceId: string) {
  return useApiMutation<PageDetail, string>({
    mutationFn: (pageId) => pagesApi.archive(workspaceId, pageId),
    invalidateKeys: TREE_KEYS,
  });
}

export function useRestorePage(workspaceId: string) {
  return useApiMutation<PageDetail, string>({
    mutationFn: (pageId) => pagesApi.restore(workspaceId, pageId),
    invalidateKeys: TREE_KEYS,
  });
}

export function useTrash(workspaceId: string) {
  return useApiQuery<DataList<PageTreeItem>>({
    queryKey: trashKeys.list({ workspaceId }),
    queryFn: () => pagesApi.trash(workspaceId),
  });
}

export function useBacklinks(workspaceId: string, pageId: string) {
  return useApiQuery<{ readonly data: readonly Backlink[] }>({
    queryKey: [...pageKeys.detail(pageId), BACKLINKS],
    queryFn: () => pagesApi.backlinks(workspaceId, pageId),
  });
}

export function usePins(workspaceId: string) {
  return useApiQuery<DataList<Space>>({
    queryKey: pinKeys.list({ workspaceId }),
    queryFn: () => pagesApi.pins(workspaceId),
  });
}

export function useTogglePin(workspaceId: string) {
  return useApiMutation<DataList<Space>, PinChange>({
    mutationFn: ({ spaceId, pinned }) =>
      pinned ? pagesApi.pin(workspaceId, spaceId) : pagesApi.unpin(workspaceId, spaceId),
    invalidateKeys: [pinKeys.all],
  });
}

export function useReorderPins(workspaceId: string) {
  return useApiMutation<DataList<Space>, readonly string[]>({
    mutationFn: (spaceIds) => pagesApi.reorderPins(workspaceId, spaceIds),
    invalidateKeys: [pinKeys.all],
  });
}

export function usePageVersions(workspaceId: string, pageId: string) {
  return useApiQuery<{ readonly data: readonly PageVersion[] }>({
    queryKey: [...pageKeys.detail(pageId), VERSIONS],
    queryFn: () => pagesApi.versions(workspaceId, pageId),
  });
}

export function useRestoreVersion(workspaceId: string, pageId: string) {
  return useApiMutation<PageDetail, number>({
    mutationFn: (version) => pagesApi.restoreVersion(workspaceId, pageId, version),
    invalidateKeys: [pageKeys.all],
  });
}
