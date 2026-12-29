"use client";

import { Input } from "@anbase/components";
import { cn } from "@anbase/ui";
import { WORK_LIMITS } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useTaskSearch } from "@/features/work/hooks";
import { WORK_PARAMS } from "@/features/work/params";
import { readTextParam } from "@/lib/overlay-url";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { Overlay } from "@/lib/use-overlay";
import { Panel } from "./panel";

const SEARCH_DELAY_MS = 200;

interface Hit {
  readonly key: string;
  readonly title: string;
  readonly snippet: string;
}

/** A snippet that only repeats the key and title adds nothing to the row. */
function showsMore(hit: Hit): boolean {
  if (hit.snippet === "") return false;
  return hit.snippet !== `${hit.key} ${hit.title}`;
}

/** `?find=<text>`: tasks by key or title; typing replaces the URL, a hit opens the task. */
export function FindSpotlight({ overlay }: { overlay: Overlay }) {
  const t = useTranslations("work.find");
  const text = (readTextParam(overlay.params, WORK_PARAMS.find) ?? "").slice(
    0,
    WORK_LIMITS.textQueryMax,
  );
  const settled = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const search = useTaskSearch(settled);
  const hits = search.data?.hits ?? [];
  return (
    <Panel onClose={overlay.close} title={t("title")}>
      <Input
        aria-label={t("title")}
        autoFocus
        defaultValue={text}
        maxLength={WORK_LIMITS.textQueryMax}
        onChange={(event) => overlay.replace(event.target.value)}
        placeholder={t("placeholder")}
        size="lg"
        type="search"
      />
      {settled !== "" && hits.length === 0 && !search.isPending ? (
        <p className="py-6 text-center text-muted-foreground text-sm">{t("noHits")}</p>
      ) : null}
      <ul className="flex flex-col gap-0.5">
        {hits.map((hit) => (
          <li key={hit.key}>
            <button
              className={cn(
                "flex min-h-11 w-full flex-col items-start justify-center rounded-md px-2 py-1 text-left hover:bg-muted",
                FOCUS_RING,
              )}
              onClick={() => overlay.swapTo(WORK_PARAMS.task, hit.key)}
              type="button"
            >
              <span className="flex w-full items-center gap-2 text-sm">
                <span className="font-mono text-muted-foreground text-xs">{hit.key}</span>
                <span className="truncate">{hit.title}</span>
              </span>
              {showsMore(hit) ? (
                <span className="line-clamp-1 text-muted-foreground text-xs">{hit.snippet}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
