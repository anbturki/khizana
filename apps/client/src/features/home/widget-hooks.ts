"use client";

import { keepPreviousData, useQueryClient } from "@tanstack/react-query";
import { useApiMutation, useApiQuery } from "@/lib/query";
import { layoutKey } from "./widget-keys";
import {
  type HomeContent,
  type HomeLayout,
  type NewHomeWidget,
  type WidgetArrangement,
  type WidgetGallery,
  widgetsApi,
} from "./widgets-api";

const GALLERY = "gallery";
const CONTENT = "content";
const LAYOUT_SCOPE = "home-layout";
// What the member may add changes with installs, spaces and pages, so it is read fresh each time.
const ALWAYS_STALE = 0;
// Revealed values of a sensitive app are not kept once nothing shows them.
const FORGET_AT_ONCE = 0;

export function useHomeLayout(workspaceId: string) {
  return useApiQuery<HomeLayout>({
    queryKey: layoutKey(workspaceId),
    queryFn: () => widgetsApi.layout(workspaceId),
  });
}

export function useWidgetGallery(workspaceId: string) {
  return useApiQuery<WidgetGallery>({
    queryKey: [...layoutKey(workspaceId), GALLERY],
    queryFn: () => widgetsApi.gallery(workspaceId),
    staleTime: ALWAYS_STALE,
  });
}

/** Every app and page widget's content in one read; `reveal` names sensitive ones to show. */
export function useHomeContent(workspaceId: string, reveal: readonly string[], enabled: boolean) {
  const revealing = reveal.length > 0;
  return useApiQuery<HomeContent>({
    queryKey: [...layoutKey(workspaceId), CONTENT, ...reveal],
    queryFn: () => widgetsApi.content(workspaceId, reveal),
    enabled,
    gcTime: revealing ? FORGET_AT_ONCE : undefined,
    placeholderData: keepPreviousData,
  });
}

/**
 * Every layout change answers with the whole layout, which becomes the cached one. Changes to one
 * home run one after another (one mutation scope), and the layout is read again once each settles.
 */
function useLayoutMutation<V>(
  workspaceId: string,
  request: (variables: V) => ReturnType<typeof widgetsApi.layout>,
) {
  const queryClient = useQueryClient();
  const key = layoutKey(workspaceId);
  return useApiMutation<HomeLayout, V>({
    mutationFn: request,
    scope: { id: `${LAYOUT_SCOPE}:${workspaceId}` },
    onSuccess: (layout) => {
      queryClient.setQueryData(key, layout);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

export function useAddWidgets(workspaceId: string) {
  return useLayoutMutation<readonly NewHomeWidget[]>(workspaceId, (widgets) =>
    widgetsApi.add(workspaceId, widgets),
  );
}

export interface WidgetChange extends WidgetArrangement {
  readonly widgetId: string;
}

export function useArrangeWidget(workspaceId: string) {
  return useLayoutMutation<WidgetChange>(workspaceId, ({ widgetId, ...arrangement }) =>
    widgetsApi.arrange(workspaceId, widgetId, arrangement),
  );
}

export function useRemoveWidget(workspaceId: string) {
  return useLayoutMutation<string>(workspaceId, (widgetId) =>
    widgetsApi.remove(workspaceId, widgetId),
  );
}

export function useResetHome(workspaceId: string) {
  return useLayoutMutation<void>(workspaceId, () => widgetsApi.reset(workspaceId));
}
