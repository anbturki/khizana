"use client";

import { cn } from "@anbase/ui";
import {
  EMBED_VERSION_MODE,
  PAGE_EMBED_NODE,
  PAGE_EMBED_STATE,
  type PageEmbedAttrs,
  pageEmbedSchema,
} from "@khizana/shared/host";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useTranslations } from "next-intl";
import { EMBED_GONE, useEmbed } from "@/features/pages/embed-hooks";
import { EmbedBody, EmbedGone, EmbedNotice, EmbedSkeleton } from "./embed-body";
import { EmbedHeader } from "./embed-header";
import { type EmbedHost, useEmbedHost } from "./embed-host";

/** The attribute changes an embed's version controls make. */
export interface EmbedActions {
  readonly pin: (version: number) => void;
  readonly followLatest: () => void;
  readonly showWholePage: () => void;
}

function savedAttrs(attrs: Record<string, unknown>): PageEmbedAttrs | null {
  const parsed = pageEmbedSchema.safeParse({ type: PAGE_EMBED_NODE, attrs });
  return parsed.success ? parsed.data.attrs : null;
}

function EmbedContent({ attrs, host, actions }: EmbedContentProps) {
  const t = useTranslations("pages.embed");
  const saved = attrs !== null && host.savedBlockIds.has(attrs.id);
  const embed = useEmbed({
    workspaceId: host.workspaceId,
    hostPageId: host.hostPageId,
    blockId: attrs?.id ?? "",
    docVersion: host.docVersion,
    enabled: saved,
  });

  if (attrs === null || !saved) return <EmbedNotice label={t("saving")} />;
  if (embed.isError) return <EmbedNotice label={t("failed")} />;
  const loaded = embed.data;
  if (loaded === undefined) return <EmbedSkeleton label={t("loading")} />;
  if (loaded.state === EMBED_GONE) {
    return (
      <EmbedGone actions={actions} code={loaded.code} editable={host.editable} mode={attrs.mode} />
    );
  }
  if (loaded.state === PAGE_EMBED_STATE.unavailable) {
    return <EmbedNotice label={t("unavailable")} />;
  }
  return (
    <>
      <EmbedHeader actions={actions} editable={host.editable} embed={loaded} />
      <EmbedBody embed={loaded} />
    </>
  );
}

interface EmbedContentProps {
  readonly attrs: PageEmbedAttrs | null;
  readonly host: EmbedHost;
  readonly actions: EmbedActions;
}

/** A doc block that shows a board of a canvas, or a section of a doc, as the api resolves it. */
export function EmbedView({ node, updateAttributes, selected }: ReactNodeViewProps) {
  const host = useEmbedHost();
  const actions: EmbedActions = {
    pin: (version) => updateAttributes({ mode: EMBED_VERSION_MODE.pinned, version }),
    followLatest: () => updateAttributes({ mode: EMBED_VERSION_MODE.latest, version: null }),
    showWholePage: () => updateAttributes({ target: null }),
  };

  return (
    <NodeViewWrapper
      as="figure"
      className={cn("flex flex-col gap-3 rounded-xl p-3", selected ? "bg-muted" : "bg-muted/50")}
      contentEditable={false}
      data-type={PAGE_EMBED_NODE}
    >
      <EmbedContent actions={actions} attrs={savedAttrs(node.attrs)} host={host} />
    </NodeViewWrapper>
  );
}
