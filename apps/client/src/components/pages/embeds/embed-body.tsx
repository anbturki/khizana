"use client";

import { Button, Skeleton } from "@anbase/components";
import {
  EMBED_VERSION_MODE,
  type EmbedVersionMode,
  PAGE_ERROR_CODES,
  PAGE_KIND,
} from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import type { BoardEmbed, DocEmbed, EmbedGoneCode, ShownEmbed } from "@/features/pages/embed-api";
import { BoardFrame } from "../boards/board-frame";
import type { EmbedActions } from "./embed-view";

const PARAGRAPH_BREAK = /\n{2,}/;

/** A muted one-line state: saving, unavailable or failed. */
export function EmbedNotice({ label }: { label: string }) {
  return <p className="text-muted-foreground text-sm">{label}</p>;
}

export function EmbedSkeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-3" role="status">
      <span className="sr-only">{label}</span>
      <Skeleton aria-hidden className="h-5 w-2/5" />
      <Skeleton aria-hidden className="aspect-video w-full" />
    </div>
  );
}

export interface EmbedGoneProps {
  readonly code: EmbedGoneCode;
  readonly mode: EmbedVersionMode;
  readonly editable: boolean;
  readonly actions: EmbedActions;
}

/** The pinned version or the board or section is gone: say so, and offer the way back. */
export function EmbedGone({ code, mode, editable, actions }: EmbedGoneProps) {
  const t = useTranslations("pages.embed");
  const versionGone = code === PAGE_ERROR_CODES.embedVersionGone;
  const pinned = mode === EMBED_VERSION_MODE.pinned;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <EmbedNotice label={versionGone ? t("versionGone") : t("targetGone")} />
      {editable ? (
        <Button
          onClick={pinned ? actions.followLatest : actions.showWholePage}
          size="xs"
          type="button"
          variant="ghost"
        >
          {pinned ? t("switchToLatest") : t("showWholePage")}
        </Button>
      ) : null}
    </div>
  );
}

function BoardBody({ embed }: { embed: BoardEmbed }) {
  const t = useTranslations("pages.embed");
  const { board } = embed;
  return (
    <div className="flex w-full" style={{ aspectRatio: `${board.w} / ${board.h}` }}>
      <BoardFrame
        board={board}
        label={t("boardFrame", { board: board.title, title: embed.title })}
        styles={embed.styles}
      />
    </div>
  );
}

// The excerpt is shown as plain text: it is never parsed as markup.
function DocBody({ embed }: { embed: DocEmbed }) {
  const t = useTranslations("pages.embed");
  const paragraphs = embed.markdown.text
    .split(PARAGRAPH_BREAK)
    .filter((part) => part.trim() !== "");
  return (
    <div className="flex flex-col gap-2 text-sm">
      {paragraphs.map((paragraph, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: an excerpt's paragraphs never reorder
        <p className="whitespace-pre-wrap" key={index}>
          {paragraph}
        </p>
      ))}
      {embed.markdown.truncated ? <EmbedNotice label={t("truncated")} /> : null}
    </div>
  );
}

export function EmbedBody({ embed }: { embed: ShownEmbed }) {
  if (embed.kind === PAGE_KIND.canvas) return <BoardBody embed={embed} />;
  return <DocBody embed={embed} />;
}
