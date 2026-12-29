"use client";

import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { type FocusRequest, focusAfterRemoval } from "@/features/home/widget-focus";
import { useHomeLayout } from "@/features/home/widget-hooks";
import { SIZE_SPANS } from "@/features/home/widget-layout";
import type { HomeWidget } from "@/features/home/widgets-api";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { isOverlayOpen, OVERLAY_PARAMS, readTextParam } from "@/lib/overlay-url";
import { type Overlay, useOverlay } from "@/lib/use-overlay";
import { WidgetGalleryDialog } from "./gallery/widget-gallery-dialog";
import { HomeContentProvider } from "./home-content";
import { HomeEmpty } from "./home-empty";
import { HomeToolbar } from "./home-toolbar";
import { ResetHomeDialog } from "./reset-home-dialog";
import { WidgetBody } from "./widget-body";
import { type LayoutEvents, WidgetControls } from "./widget-controls";

interface HomeGridProps {
  readonly widgets: readonly HomeWidget[];
  readonly customizing: boolean;
  readonly focus: FocusRequest | null;
  readonly events: LayoutEvents;
}

function HomeGrid({ widgets, customizing, focus, events }: HomeGridProps) {
  const t = useTranslations("home.widgets");
  return (
    <ul aria-label={t("homeLabel")} className="grid grid-cols-2 gap-5 md:grid-cols-4">
      {widgets.map((widget) => (
        <li className={cn("flex min-w-0 flex-col gap-2", SIZE_SPANS[widget.size])} key={widget.id}>
          {customizing ? (
            <WidgetControls count={widgets.length} events={events} focus={focus} widget={widget} />
          ) : null}
          <div className="flex min-h-0 flex-1 flex-col">
            <WidgetBody widget={widget} />
          </div>
        </li>
      ))}
    </ul>
  );
}

interface HomeOverlaysProps {
  readonly gallery: Overlay;
  readonly reset: Overlay;
}

function HomeOverlays({ gallery, reset }: HomeOverlaysProps) {
  const galleryText = readTextParam(gallery.params, OVERLAY_PARAMS.addWidget);
  return (
    <>
      {galleryText === null ? null : (
        <WidgetGalleryDialog
          onClose={gallery.close}
          query={{ text: galleryText, onText: gallery.replace }}
        />
      )}
      {isOverlayOpen(reset.params, OVERLAY_PARAMS.resetHome) ? (
        <ResetHomeDialog onClose={reset.close} />
      ) : null}
    </>
  );
}

/** Focus and screen-reader announcements that follow each change made in customize mode. */
function useLayoutEvents(widgets: readonly HomeWidget[]) {
  const t = useTranslations("home.widgets");
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const events: LayoutEvents = {
    moved(widgetId, name, position, direction) {
      setFocus({ widgetId, direction });
      setAnnouncement(t("moved", { name, position: position + 1 }));
    },
    resized(name, size) {
      setAnnouncement(t("resized", { name, size: t(`sizes.${size}`) }));
    },
    removed(widgetId, name) {
      const ids = widgets.map((widget) => widget.id);
      setFocus(focusAfterRemoval(ids, widgetId));
      setAnnouncement(t("removed", { name }));
    },
  };
  return { focus, announcement, events };
}

/**
 * The member's home: the widgets they placed, in order. Customize mode is `?customize`, the
 * gallery `?add-widget=<page search>` and the reset confirmation `?reset-home`.
 */
export function HomeScreen() {
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const layout = useHomeLayout(workspace.id);
  const customize = useOverlay(OVERLAY_PARAMS.customize);
  const gallery = useOverlay(OVERLAY_PARAMS.addWidget);
  const reset = useOverlay(OVERLAY_PARAMS.resetHome);
  const customizing = isOverlayOpen(customize.params, OVERLAY_PARAMS.customize);
  const widgets = layout.data?.data ?? [];
  const { focus, announcement, events } = useLayoutEvents(widgets);

  function body() {
    if (layout.isPending) return <LoadingRegion label={states("loading")} />;
    if (layout.isError) {
      return <ErrorRegion error={layout.error} onRetry={() => layout.refetch()} />;
    }
    if (widgets.length === 0) {
      const focusAdd = focus !== null && "addWidget" in focus;
      return <HomeEmpty autoFocusAdd={focusAdd} onAddWidget={() => gallery.open()} />;
    }
    return (
      <HomeContentProvider widgets={widgets}>
        <HomeToolbar
          customizing={customizing}
          onAddWidget={() => gallery.open()}
          onCustomize={() => customize.open()}
          onDone={customize.close}
          onReset={() => reset.open()}
        />
        <HomeGrid customizing={customizing} events={events} focus={focus} widgets={widgets} />
      </HomeContentProvider>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {body()}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <HomeOverlays gallery={gallery} reset={reset} />
    </div>
  );
}
