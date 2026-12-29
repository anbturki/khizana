"use client";

import { Button } from "@anbase/components";
import { WIDGET_CONTENT_TYPE } from "@khizana/shared/host";
import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import { SurfaceSection } from "@/components/layout/surface-section";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { HomeWidget } from "@/features/home/widgets-api";
import { CONTENT_STATUS, useWidgetContent } from "./home-content";
import { ShapeView } from "./shapes/shape-view";
import { UnavailableWidget } from "./unavailable-widget";
import { useAppHref } from "./use-app-href";

/** A sensitive app's values stay hidden, and unread, until the member asks to see them. */
function HiddenValues({ onReveal }: { onReveal: () => void }) {
  const t = useTranslations("home.widgets");
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-muted-foreground text-sm">{t("hiddenValues")}</p>
      <Button onClick={onReveal} size="sm" type="button" variant="outline">
        <Eye aria-hidden />
        {t("showValues")}
      </Button>
    </div>
  );
}

function AppWidgetContent({ widget }: { widget: HomeWidget }) {
  const states = useTranslations("states");
  const appHref = useAppHref(widget.app);
  const { state, reveal, retry } = useWidgetContent(widget.id);

  if (state.status === CONTENT_STATUS.pending) return <LoadingRegion label={states("loading")} />;
  if (state.status === CONTENT_STATUS.error) {
    return <ErrorRegion error={state.error} onRetry={retry} />;
  }
  const { content } = state;
  switch (content?.type) {
    case WIDGET_CONTENT_TYPE.app:
      return <ShapeView appHref={appHref} result={content.value} />;
    case WIDGET_CONTENT_TYPE.hidden:
      return <HiddenValues onReveal={reveal} />;
    case WIDGET_CONTENT_TYPE.failed:
      return <ErrorRegion error={null} onRetry={retry} />;
    default:
      return <UnavailableWidget widget={widget} />;
  }
}

export function AppWidget({ widget }: { widget: HomeWidget }) {
  return (
    <SurfaceSection className="h-full" title={widget.title}>
      <AppWidgetContent widget={widget} />
    </SurfaceSection>
  );
}
