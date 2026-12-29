"use client";

import { Button } from "@anbase/components";
import { PAGE_KIND } from "@khizana/shared/host";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ShownEmbed } from "@/features/pages/embed-api";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";
import { PageKindTile } from "../page-kind-tile";
import { EmbedVersionMenu } from "./embed-version-menu";
import type { EmbedActions } from "./embed-view";

function useShownPart(embed: ShownEmbed): string {
  const t = useTranslations("pages.embed");
  if (embed.kind === PAGE_KIND.canvas) return embed.board.title;
  return embed.section?.heading ?? t("wholePage");
}

function StaleNote({ embed, editable, actions }: EmbedHeaderProps) {
  const t = useTranslations("pages.embed");
  return (
    <span className="flex items-center gap-1 text-muted-foreground text-xs">
      {t("stale", { version: embed.version, latest: embed.latestVersion })}
      {editable ? (
        <Button
          onClick={() => actions.pin(embed.latestVersion)}
          size="xs"
          type="button"
          variant="ghost"
        >
          {t("updateToLatest")}
        </Button>
      ) : null}
    </span>
  );
}

export interface EmbedHeaderProps {
  readonly embed: ShownEmbed;
  readonly editable: boolean;
  readonly actions: EmbedActions;
}

/** What the embed shows and which version, with the way to open the page it comes from. */
export function EmbedHeader({ embed, editable, actions }: EmbedHeaderProps) {
  const t = useTranslations("pages.embed");
  const tPages = useTranslations("pages");
  const { workspace } = useWorkspace();
  const part = useShownPart(embed);
  const title = embed.title === "" ? tPages("untitled") : embed.title;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <PageKindTile kind={embed.kind} />
      <figcaption className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="truncate font-medium text-sm">{title}</span>
        {part === "" ? null : (
          <span className="truncate text-muted-foreground text-xs">{part}</span>
        )}
      </figcaption>
      {editable ? (
        <EmbedVersionMenu actions={actions} embed={embed} />
      ) : (
        <span className="text-muted-foreground text-xs">
          {embed.pinned ? t("pinned", { version: embed.version }) : t("latest")}
        </span>
      )}
      {embed.stale ? <StaleNote actions={actions} editable={editable} embed={embed} /> : null}
      <Button asChild size="xs" variant="ghost">
        <Link aria-label={t("openTitled", { title })} href={pagePath(workspace.slug, embed.pageId)}>
          <ArrowUpRight aria-hidden />
          {t("open")}
        </Link>
      </Button>
    </div>
  );
}
