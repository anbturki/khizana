"use client";

import { DialogContent, DialogRoot, DialogTitle } from "@anbase/components";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useId, useState } from "react";
import { movedIndex, spotlightOptions } from "@/features/search/spotlight";
import { useRecentSearches } from "@/features/search/use-recent-searches";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import type { Overlay } from "@/lib/use-overlay";
import { SpotlightFooter } from "./spotlight-footer";
import { SpotlightInput } from "./spotlight-input";
import { SpotlightPreview } from "./spotlight-preview";
import { SpotlightResults } from "./spotlight-results";
import { useSpotlightPick } from "./use-spotlight-pick";
import { useSpotlightSources } from "./use-spotlight-sources";

// Full screen on a phone; on wider screens a column under the top bar, as tall as its results
// and never past the bottom margin. The vendored content keeps its border.
const CONTENT_CLASS =
  "inset-0 flex max-w-none translate-x-0 translate-y-0 flex-col gap-0 outline-none overflow-hidden rounded-none bg-card p-0 shadow-(--shadow-float) md:inset-x-6 md:top-[6.875rem] md:bottom-6 md:mx-auto md:h-fit md:max-h-[calc(100%-8.375rem)] md:max-w-[56.25rem] md:rounded-3xl";

const STEP_BY_KEY: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };
const ENTER = "Enter";

export interface SpotlightDialogProps {
  /** The query in the URL when the spotlight opened. */
  readonly initialText: string;
  readonly overlay: Overlay;
}

/**
 * The field keeps its own state and writes it to the URL, never reads it back while open: the URL
 * catches up after a render, and a controlled value would drop keys typed in between.
 */
export function SpotlightDialog({ initialText, overlay }: SpotlightDialogProps) {
  const t = useTranslations("spotlight");
  const listId = useId();
  const { recent, remember } = useRecentSearches();
  const [text, setText] = useState(initialText);
  const { sources, items, searching } = useSpotlightSources(text, recent);
  const pick = useSpotlightPick(overlay, remember, changeText);
  const [active, setActive] = useState({ text, index: 0 });
  const options = spotlightOptions(sources);
  const activeIndex = active.text === text ? active.index : 0;
  const optionElementId = (index: number) => `${listId}-option-${index}`;
  const apps = new Map(items.map((item) => [item.entry.app, item]));
  const activeOption = options[activeIndex];
  const previewed = activeOption?.group === "apps" ? apps.get(activeOption.app.app) : undefined;

  function changeText(next: string) {
    setText(next);
    overlay.replace(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const step = STEP_BY_KEY[event.key];
    if (step !== undefined) {
      event.preventDefault();
      setActive({ text, index: movedIndex(activeIndex, step, options.length) });
      return;
    }
    if (event.key === ENTER && activeOption !== undefined) {
      event.preventDefault();
      pick(activeOption, text);
    }
  }

  return (
    <DialogRoot onOpenChange={(open) => open || overlay.close()} open>
      <DialogContent aria-describedby={undefined} className={CONTENT_CLASS} showCloseButton={false}>
        <DialogTitle className="sr-only">{t("title")}</DialogTitle>
        <SpotlightInput
          activeId={options.length ? optionElementId(activeIndex) : undefined}
          expanded={Boolean(options.length)}
          listId={listId}
          onChange={changeText}
          onKeyDown={onKeyDown}
          searching={searching}
          value={text}
        />
        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-2">
            {options.length ? (
              <SpotlightResults
                activeIndex={activeIndex}
                apps={apps}
                listId={listId}
                onHover={(index) => setActive({ text, index })}
                onPick={(option) => pick(option, text)}
                optionElementId={optionElementId}
                options={options}
                query={text}
              />
            ) : (
              <SpotlightMessage searching={searching} text={text} />
            )}
          </div>
          {previewed === undefined ? null : (
            <SpotlightPreview
              item={previewed}
              onDetails={() => overlay.swapTo(OVERLAY_PARAMS.addApps, previewed.entry.app)}
            />
          )}
        </div>
        <SpotlightFooter count={options.length} />
      </DialogContent>
    </DialogRoot>
  );
}

/** Bare and centred: nothing typed yet, still searching, or no results. */
function SpotlightMessage({ text, searching }: { text: string; searching: boolean }) {
  const t = useTranslations("spotlight");
  const typed = text.trim() !== "";
  let message = t("idle");
  if (typed) message = searching ? t("searching") : t("noResults", { query: text.trim() });
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12 text-center">
      <p aria-live="polite" className="text-muted-foreground text-sm">
        {message}
      </p>
    </div>
  );
}
