"use client";

import { cn } from "@anbase/ui";
import { WIDGET_CONTENT_TYPE } from "@khizana/shared/host";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { SurfaceSection } from "@/components/layout/surface-section";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { HomeWidget } from "@/features/home/widgets-api";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";
import { CONTENT_STATUS, useWidgetContent } from "./home-content";
import { UnavailableWidget } from "./unavailable-widget";

function PageExcerpt({ widget }: { widget: HomeWidget }) {
  const t = useTranslations("home.widgets");
  const states = useTranslations("states");
  const { state, retry } = useWidgetContent(widget.id);

  if (state.status === CONTENT_STATUS.pending) return <LoadingRegion label={states("loading")} />;
  if (state.status === CONTENT_STATUS.error) {
    return <ErrorRegion error={state.error} onRetry={retry} />;
  }
  if (state.content?.type !== WIDGET_CONTENT_TYPE.page) {
    return <UnavailableWidget widget={widget} />;
  }
  if (state.content.excerpt === "") {
    return <p className="text-muted-foreground text-sm">{t("emptyPage")}</p>;
  }
  return <p className="line-clamp-6 whitespace-pre-line text-sm">{state.content.excerpt}</p>;
}

/** A page's opening text on home, read-only; the page opens for anything more. */
export function PageWidget({ widget, pageId }: { widget: HomeWidget; pageId: string }) {
  const t = useTranslations("home.widgets");
  const pages = useTranslations("pages");
  const { workspace } = useWorkspace();
  return (
    <SurfaceSection className="h-full" title={widget.title ?? pages("untitled")}>
      <PageExcerpt widget={widget} />
      <Link
        className={cn("self-start rounded-lg font-semibold text-primary-text text-sm", FOCUS_RING)}
        href={pagePath(workspace.slug, pageId)}
      >
        {t("openPage")}
      </Link>
    </SurfaceSection>
  );
}
