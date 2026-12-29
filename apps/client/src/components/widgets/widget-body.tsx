"use client";

import { WIDGET_KIND } from "@khizana/shared/host";
import type { HomeWidget } from "@/features/home/widgets-api";
import { AppWidget } from "./app-widget";
import { HOST_CARD_REGISTRY } from "./host-cards/registry";
import { PageWidget } from "./page-widget";
import { TileWidget } from "./tile-widget";
import { UnavailableWidget } from "./unavailable-widget";
import { hostCardOf } from "./widget-label";

function Unavailable({ widget }: { widget: HomeWidget }) {
  return (
    <div className="h-full rounded-3xl bg-card p-5">
      <UnavailableWidget widget={widget} />
    </div>
  );
}

/** What one widget shows; the host renders every kind, an app only supplies data. */
export function WidgetBody({ widget }: { widget: HomeWidget }) {
  if (!widget.available) return <Unavailable widget={widget} />;
  switch (widget.kind) {
    case WIDGET_KIND.hostCard: {
      const card = hostCardOf(widget);
      if (card === null) return <Unavailable widget={widget} />;
      const { Card } = HOST_CARD_REGISTRY[card];
      return <Card />;
    }
    case WIDGET_KIND.appWidget:
      return <AppWidget widget={widget} />;
    case WIDGET_KIND.appTile:
      return <TileWidget widget={widget} />;
    case WIDGET_KIND.page:
      if (widget.ref === null) return <Unavailable widget={widget} />;
      return <PageWidget pageId={widget.ref} widget={widget} />;
  }
}
