"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Clock, History, Link2, type LucideIcon, Type } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useBacklinks } from "@/features/pages/hooks";
import { textStats } from "@/features/pages/outline";
import { useWorkspace } from "@/features/workspaces/workspace-context";

function MetaPart({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden className="size-3.5" />
      {children}
    </span>
  );
}

export interface PageMetaProps {
  readonly editor: Editor;
  readonly pageId: string;
  readonly updatedAt: string;
}

/**
 * Under the title in read mode: when the page changed, and only the other facts that exist, such
 * as its length and reading time.
 */
export function PageMeta({ editor, pageId, updatedAt }: PageMetaProps) {
  const t = useTranslations("pages");
  const format = useFormatter();
  const now = useNow();
  const { workspace } = useWorkspace();
  const linkedFrom = useBacklinks(workspace.id, pageId).data?.data.length ?? 0;
  const { words, characters, minutes } = useEditorState({
    editor,
    selector: ({ editor: current }) => textStats(current.state.doc),
  });

  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1.5 text-muted-foreground text-sm">
      <MetaPart icon={History}>
        {t("updated", { when: format.relativeTime(new Date(updatedAt), now) })}
      </MetaPart>
      {minutes === 0 ? null : <MetaPart icon={Clock}>{t("readingTime", { minutes })}</MetaPart>}
      {words === 0 ? null : (
        <MetaPart icon={Type}>{t("textCount", { words, characters })}</MetaPart>
      )}
      {linkedFrom === 0 ? null : (
        <MetaPart icon={Link2}>{t("linkedFrom", { count: linkedFrom })}</MetaPart>
      )}
    </p>
  );
}
