"use client";

import { HOST_CARDS, type HostCard, WIDGET_KIND } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import type { HomeWidget } from "@/features/home/widgets-api";

export function hostCardOf(widget: Pick<HomeWidget, "kind" | "key">): HostCard | null {
  if (widget.kind !== WIDGET_KIND.hostCard) return null;
  return HOST_CARDS.find((card) => card === widget.key) ?? null;
}

/**
 * The name a member knows a widget by, for headings and control labels. A widget whose source is
 * gone is named by its kind, so its controls still say what they act on.
 */
export function useWidgetLabel(widget: HomeWidget): string {
  const t = useTranslations("home.widgets");
  const card = hostCardOf(widget);
  if (card !== null) return t(`cards.${card}`);
  return widget.title ?? t(`unavailableKinds.${widget.kind}`);
}
