"use client";

import { Textarea } from "@anbase/components";
import type { Board, CanvasLimits } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useId } from "react";

interface SourceFieldProps {
  readonly label: string;
  readonly value: string;
  readonly maxChars: number;
  readonly onChange: (value: string) => void;
}

function SourceField({ label, value, maxChars, onChange }: SourceFieldProps) {
  const t = useTranslations("pages.canvas");
  const id = useId();
  const full = value.length >= maxChars;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <label className="font-medium text-sm" htmlFor={id}>
        {label}
      </label>
      <Textarea
        aria-describedby={full ? `${id}-limit` : undefined}
        className="min-h-40 flex-1 resize-none font-mono text-xs"
        id={id}
        maxLength={maxChars}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        value={value}
      />
      {full ? (
        <p className="text-destructive text-xs" id={`${id}-limit`}>
          {t("sourceFull", { max: maxChars })}
        </p>
      ) : null}
    </div>
  );
}

export interface BoardSourceProps {
  readonly board: Board;
  readonly styles: string;
  readonly limits: CanvasLimits;
  readonly onHtmlChange: (html: string) => void;
  readonly onStylesChange: (styles: string) => void;
}

/** The board's markup and the page's shared styles as text, for people who write HTML. */
export function BoardSource({
  board,
  styles,
  limits,
  onHtmlChange,
  onStylesChange,
}: BoardSourceProps) {
  const t = useTranslations("pages.canvas");
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SourceField
        label={t("boardHtml")}
        maxChars={limits.boardHtmlChars}
        onChange={onHtmlChange}
        value={board.html}
      />
      <SourceField
        label={t("sharedStyles")}
        maxChars={limits.stylesChars}
        onChange={onStylesChange}
        value={styles}
      />
    </div>
  );
}
