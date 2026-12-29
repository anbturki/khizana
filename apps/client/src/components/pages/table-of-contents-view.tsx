"use client";

import { cn } from "@anbase/ui";
import type { HeadingLevel } from "@khizana/shared/host";
import { NodeViewWrapper, type ReactNodeViewProps, useEditorState } from "@tiptap/react";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { headingElement, pageOutline } from "@/features/pages/outline";

const LEVEL_INDENT = { 1: "ps-0", 2: "ps-4", 3: "ps-8" } as const satisfies Record<
  HeadingLevel,
  string
>;

/** The page's headings, kept in step with the body; a click scrolls the content to one. */
export function TableOfContentsView({ editor, selected }: ReactNodeViewProps) {
  const t = useTranslations("pages");
  const entries = useEditorState({
    editor,
    selector: ({ editor: current }) => pageOutline(current.state.doc),
  });

  return (
    <NodeViewWrapper
      aria-label={t("blocks.tableOfContents")}
      as="nav"
      className={cn("toc-block", selected && "toc-block-selected")}
      contentEditable={false}
    >
      {entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("tocEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {entries.map((entry) => (
            <li className={LEVEL_INDENT[entry.level]} key={entry.pos}>
              <button
                className={cn(
                  "rounded-md px-1.5 py-0.5 text-start text-muted-foreground text-sm hover:bg-well hover:text-foreground",
                  FOCUS_RING,
                )}
                onClick={() => headingElement(editor, entry)?.scrollIntoView({ block: "start" })}
                type="button"
              >
                {entry.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </NodeViewWrapper>
  );
}
