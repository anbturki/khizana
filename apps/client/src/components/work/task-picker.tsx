"use client";

import { Input } from "@anbase/components";
import { cn } from "@anbase/ui";
import { WORK_LIMITS } from "@khizana/shared/work";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { useTaskSearch } from "@/features/work/hooks";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const SEARCH_DELAY_MS = 250;

export interface TaskPickerProps {
  readonly label: string;
  /** Keys that cannot be picked, such as the task itself. */
  readonly exclude: readonly string[];
  readonly onPick: (key: string) => void;
}

/** Finds a task by words in its key or title, so a key is picked, never typed. */
export function TaskPicker({ label, exclude, onPick }: TaskPickerProps) {
  const t = useTranslations("work.picker");
  const [text, setText] = useState("");
  const settled = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const search = useTaskSearch(settled);
  const hits = (search.data?.hits ?? []).filter((hit) => !exclude.includes(hit.key));
  return (
    <div className="flex flex-col gap-1">
      <Input
        aria-label={label}
        maxLength={WORK_LIMITS.textQueryMax}
        onChange={(event) => setText(event.target.value)}
        placeholder={label}
        value={text}
      />
      {settled === "" ? null : (
        <ul className="flex flex-col gap-0.5">
          {hits.length === 0 && !search.isPending ? (
            <li className="px-2 py-1 text-muted-foreground text-xs">{t("noHits")}</li>
          ) : null}
          {hits.map((hit) => (
            <li key={hit.key}>
              <button
                className={cn(
                  "flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted",
                  FOCUS_RING,
                )}
                onClick={() => {
                  onPick(hit.key);
                  setText("");
                }}
                type="button"
              >
                <span className="font-mono text-muted-foreground text-xs">{hit.key}</span>
                <span className="truncate">{hit.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
