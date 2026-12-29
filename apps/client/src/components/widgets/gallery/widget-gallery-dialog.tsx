"use client";

import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogRoot,
  DialogTitle,
} from "@anbase/components";
import {
  WIDGET_KIND,
  type WidgetSource,
  widgetSourceColumns,
  widgetSourceKey,
} from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useAddWidgets, useHomeLayout, useWidgetGallery } from "@/features/home/widget-hooks";
import type { WidgetGallery } from "@/features/home/widgets-api";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { HOST_CARD_REGISTRY } from "../host-cards/registry";
import { GalleryOption, GallerySection } from "./gallery-option";
import { PageSearch } from "./page-search";

export interface GalleryActions {
  readonly isOnHome: (source: WidgetSource) => boolean;
  readonly add: (source: WidgetSource) => void;
  readonly pending: boolean;
}

function useGalleryActions(workspaceId: string): GalleryActions & { error: Error | null } {
  const layout = useHomeLayout(workspaceId);
  const add = useAddWidgets(workspaceId);
  const onHome = new Set(
    (layout.data?.data ?? []).map((widget) =>
      widgetSourceKey({
        kind: widget.kind,
        app: widget.app,
        widgetKey: widget.key,
        ref: widget.ref,
      }),
    ),
  );
  return {
    isOnHome: (source) => onHome.has(widgetSourceKey(widgetSourceColumns(source))),
    add: (source) => add.mutate([{ source }]),
    pending: add.isPending,
    error: add.error,
  };
}

interface PageQuery {
  readonly text: string;
  readonly onText: (text: string) => void;
}

interface GalleryListsProps {
  readonly gallery: WidgetGallery;
  readonly actions: GalleryActions;
  readonly query: PageQuery;
}

function GalleryLists({ gallery, actions, query }: GalleryListsProps) {
  const t = useTranslations("home.widgets");
  const option = (source: WidgetSource) => ({
    added: actions.isOnHome(source),
    pending: actions.pending,
    onAdd: () => actions.add(source),
  });
  return (
    <div className="flex flex-col gap-5">
      <GallerySection title={t("galleryCards")}>
        {gallery.hostCards.map((card) => {
          const Icon = HOST_CARD_REGISTRY[card].icon;
          return (
            <GalleryOption
              glyph={<Icon aria-hidden className="size-5 text-muted-foreground" />}
              key={card}
              label={t(`cards.${card}`)}
              {...option({ kind: WIDGET_KIND.hostCard, card })}
            />
          );
        })}
      </GallerySection>
      {gallery.appWidgets.length === 0 ? null : (
        <GallerySection title={t("galleryAppWidgets")}>
          {gallery.appWidgets.map((widget) => (
            <GalleryOption
              detail={widget.appName}
              key={`${widget.app}/${widget.key}`}
              label={widget.title}
              {...option({ kind: WIDGET_KIND.appWidget, app: widget.app, key: widget.key })}
            />
          ))}
        </GallerySection>
      )}
      {gallery.appTiles.length === 0 ? null : (
        <GallerySection title={t("galleryAppTiles")}>
          {gallery.appTiles.map((tile) => (
            <GalleryOption
              key={tile.id}
              label={tile.name}
              {...option({ kind: WIDGET_KIND.appTile, app: tile.id })}
            />
          ))}
        </GallerySection>
      )}
      {gallery.spaces.length === 0 ? null : (
        <GallerySection title={t("gallerySpaces")}>
          {gallery.spaces.map((space) => (
            <GalleryOption
              key={space.id}
              label={space.name}
              {...option({ kind: WIDGET_KIND.appTile, spaceId: space.id })}
            />
          ))}
        </GallerySection>
      )}
      <PageSearch actions={actions} onText={query.onText} text={query.text} />
    </div>
  );
}

function GalleryBody({ query }: { query: PageQuery }) {
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const gallery = useWidgetGallery(workspace.id);
  const actions = useGalleryActions(workspace.id);

  if (gallery.isPending) return <LoadingRegion label={states("loading")} />;
  if (gallery.isError)
    return <ErrorRegion error={gallery.error} onRetry={() => gallery.refetch()} />;
  return (
    <>
      {actions.error === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {actions.error.message}
        </p>
      )}
      <GalleryLists actions={actions} gallery={gallery.data} query={query} />
    </>
  );
}

/** Everything the member may place on home: built-in cards, app widgets, tiles and pages. */
export interface WidgetGalleryDialogProps {
  readonly onClose: () => void;
  readonly query: PageQuery;
}

export function WidgetGalleryDialog({ onClose, query }: WidgetGalleryDialogProps) {
  const t = useTranslations("home.widgets");
  function onOpenChange(open: boolean) {
    if (!open) onClose();
  }
  return (
    <DialogRoot onOpenChange={onOpenChange} open>
      <DialogContent className="flex max-h-[85%] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("galleryTitle")}</DialogTitle>
          <DialogDescription>{t("galleryDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto">
          <GalleryBody query={query} />
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
