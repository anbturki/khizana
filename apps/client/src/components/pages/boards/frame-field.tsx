"use client";

import { Input } from "@anbase/components";
import type { CanvasLimits } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

export interface FrameFieldProps {
  readonly label: string;
  readonly value: number;
  readonly limits: CanvasLimits;
  /** Called only with a whole number inside the limits; anything else stays in the field. */
  readonly onChange: (value: number) => void;
}

function withinFrame(value: number, limits: CanvasLimits): boolean {
  return Number.isInteger(value) && value >= limits.minFrame && value <= limits.maxFrame;
}

/** A board's width or height in pixels, with the allowed range said under it when it is off. */
export function FrameField({ label, value, limits, onChange }: FrameFieldProps) {
  const t = useTranslations("pages.canvas");
  const id = useId();
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  // A resize on the stage changes the value from outside; the field follows it.
  if (value !== shown) {
    setShown(value);
    setText(String(value));
  }
  const valid = withinFrame(Number(text), limits);

  function change(next: string) {
    setText(next);
    const parsed = Number(next);
    if (next !== "" && withinFrame(parsed, limits)) onChange(parsed);
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="font-medium text-sm" htmlFor={id}>
        {label}
      </label>
      <Input
        aria-describedby={valid ? undefined : `${id}-error`}
        aria-invalid={!valid}
        id={id}
        inputMode="numeric"
        max={limits.maxFrame}
        min={limits.minFrame}
        onChange={(event) => change(event.target.value)}
        type="number"
        value={text}
      />
      {valid ? null : (
        <p className="text-destructive text-xs" id={`${id}-error`}>
          {t("frameRange", { min: limits.minFrame, max: limits.maxFrame })}
        </p>
      )}
    </div>
  );
}
