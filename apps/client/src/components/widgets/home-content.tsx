"use client";

import { WIDGET_KIND, type WidgetContent } from "@khizana/shared/host";
import { createContext, type ReactNode, useContext, useState } from "react";
import { useHomeContent } from "@/features/home/widget-hooks";
import type { HomeWidget } from "@/features/home/widgets-api";
import { useWorkspace } from "@/features/workspaces/workspace-context";

export const CONTENT_STATUS = { pending: "pending", error: "error", ready: "ready" } as const;

export type ContentState =
  | { readonly status: typeof CONTENT_STATUS.pending }
  | {
      readonly status: typeof CONTENT_STATUS.error;
      readonly error: unknown;
    }
  | { readonly status: typeof CONTENT_STATUS.ready; readonly content: WidgetContent | undefined };

interface HomeContentValue {
  contentOf(widgetId: string): ContentState;
  reveal(widgetId: string): void;
  retry(): void;
}

const PENDING: ContentState = { status: CONTENT_STATUS.pending };
const HomeContentContext = createContext<HomeContentValue>({
  contentOf: () => PENDING,
  reveal: () => {},
  retry: () => {},
});

function needsContent(widget: HomeWidget): boolean {
  return (
    widget.available && (widget.kind === WIDGET_KIND.appWidget || widget.kind === WIDGET_KIND.page)
  );
}

/** Reads every app and page widget's content at once, and the sensitive ones only once asked. */
export function HomeContentProvider({
  widgets,
  children,
}: {
  widgets: readonly HomeWidget[];
  children: ReactNode;
}) {
  const { workspace } = useWorkspace();
  const [revealed, setRevealed] = useState<readonly string[]>([]);
  const query = useHomeContent(workspace.id, revealed, widgets.some(needsContent));
  const byId = new Map(query.data?.data.map((entry) => [entry.widgetId, entry.content]));

  function contentOf(widgetId: string): ContentState {
    if (query.isError) {
      return { status: CONTENT_STATUS.error, error: query.error };
    }
    if (query.data === undefined) return PENDING;
    return { status: CONTENT_STATUS.ready, content: byId.get(widgetId) };
  }

  function reveal(widgetId: string) {
    setRevealed((current) =>
      current.includes(widgetId) ? current : [...current, widgetId].sort(),
    );
  }

  return (
    <HomeContentContext.Provider value={{ contentOf, reveal, retry: () => query.refetch() }}>
      {children}
    </HomeContentContext.Provider>
  );
}

export function useWidgetContent(widgetId: string) {
  const { contentOf, reveal, retry } = useContext(HomeContentContext);
  return { state: contentOf(widgetId), reveal: () => reveal(widgetId), retry };
}
