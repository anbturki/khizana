"use client";

import { cn } from "@anbase/ui";
import type { HeadingLevel } from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useId, useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { headingElement, type OutlineEntry, pageOutline } from "@/features/pages/outline";

const LEVEL_INDENT = { 1: "ps-2.5", 2: "ps-2.5", 3: "ps-6" } as const satisfies Record<
  HeadingLevel,
  string
>;
// A heading counts as current once it is this close to the top of the scroll region.
const CURRENT_OFFSET_PX = 96;
// One heading is not a structure worth navigating.
const MIN_ENTRIES = 2;

function currentHeading(editor: Editor, entries: readonly OutlineEntry[], top: number): number {
  let current = 0;
  entries.forEach((entry, index) => {
    const element = headingElement(editor, entry);
    if (element === null) return;
    const reached = element.getBoundingClientRect().top - top <= CURRENT_OFFSET_PX;
    if (reached) current = index;
  });
  return current;
}

function useCurrentHeading(
  editor: Editor,
  entries: readonly OutlineEntry[],
  scroller: RefObject<HTMLElement | null>,
): number {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const region = scroller.current;
    if (region === null) return;
    const update = () => {
      // The last headings of a short tail can never reach the top, so the end of the scroll selects the last one.
      const atEnd = region.scrollTop + region.clientHeight >= region.scrollHeight - 1;
      const reached = currentHeading(editor, entries, region.getBoundingClientRect().top);
      setCurrent(atEnd ? entries.length - 1 : reached);
    };
    update();
    region.addEventListener("scroll", update, { passive: true });
    return () => region.removeEventListener("scroll", update);
  }, [editor, entries, scroller]);
  return current;
}

export interface PageOutlineProps {
  readonly editor: Editor;
  /** The region the document scrolls in. */
  readonly scroller: RefObject<HTMLElement | null>;
}

/** "On this page": the body's headings, the one in view marked by tone only. */
export function PageOutline({ editor, scroller }: PageOutlineProps) {
  const t = useTranslations("pages");
  const headingId = useId();
  const entries = useEditorState({
    editor,
    selector: ({ editor: current }) => pageOutline(current.state.doc),
  });
  const current = useCurrentHeading(editor, entries, scroller);
  if (entries.length < MIN_ENTRIES) return null;

  return (
    <nav
      aria-labelledby={headingId}
      className="sticky top-0 hidden w-48 shrink-0 flex-col gap-0.5 self-start pt-2 xl:flex"
    >
      <h2
        className="px-2.5 pb-2 font-semibold text-muted-foreground text-xs uppercase tracking-wider"
        id={headingId}
      >
        {t("outline")}
      </h2>
      {entries.map((entry, index) => (
        <button
          aria-current={index === current ? "true" : undefined}
          className={cn(
            "truncate rounded-lg py-1.5 pe-2.5 text-start text-sm transition-colors",
            LEVEL_INDENT[entry.level],
            FOCUS_RING,
            index === current
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-well",
          )}
          key={entry.pos}
          onClick={() => headingElement(editor, entry)?.scrollIntoView({ block: "start" })}
          type="button"
        >
          {entry.text}
        </button>
      ))}
    </nav>
  );
}
