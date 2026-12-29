"use client";

import { useTranslations } from "next-intl";
import { AppIcon } from "@/components/apps/app-icon";
import { LauncherTile } from "@/components/home/launcher-tile";
import { SpaceIcon } from "@/components/pages/space-icon";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useCatalog } from "@/features/apps/hooks";
import type { HomeWidget } from "@/features/home/widgets-api";
import { useSpaces } from "@/features/pages/hooks";
import { spaceHref } from "@/features/pages/space-href";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { UnavailableWidget } from "./unavailable-widget";
import { useAppHref } from "./use-app-href";

const TILE_LIST = "grid grid-cols-1 justify-items-center";

function AppTile({ widget }: { widget: HomeWidget }) {
  const href = useAppHref(widget.app);
  const catalog = useCatalog();
  const entry = catalog.data?.data.find((candidate) => candidate.app === widget.app);
  const label = widget.title ?? widget.app;
  const glyph =
    entry === undefined ? null : (
      <AppIcon accent={entry.accent} icon={entry.icon} size="launcher" />
    );
  return (
    <ul className={TILE_LIST}>
      <LauncherTile action={{ href }} glyph={glyph} label={label} />
    </ul>
  );
}

function SpaceTile({ widget, spaceId }: { widget: HomeWidget; spaceId: string }) {
  const states = useTranslations("states");
  const { workspace } = useWorkspace();
  const spaces = useSpaces(workspace.id);
  if (spaces.isPending) return <LoadingRegion label={states("loading")} />;
  if (spaces.isError) return <ErrorRegion error={spaces.error} onRetry={() => spaces.refetch()} />;
  const space = spaces.data.data.find((candidate) => candidate.id === spaceId);
  if (space === undefined) return <UnavailableWidget widget={widget} />;
  return (
    <ul className={TILE_LIST}>
      <LauncherTile
        action={{ href: spaceHref(workspace.slug, space) }}
        glyph={<SpaceIcon size="launcher" space={space} />}
        label={space.name}
      />
    </ul>
  );
}

/** A launcher tile for one app or one space, linked by id. */
export function TileWidget({ widget }: { widget: HomeWidget }) {
  if (widget.ref !== null) return <SpaceTile spaceId={widget.ref} widget={widget} />;
  return <AppTile widget={widget} />;
}
