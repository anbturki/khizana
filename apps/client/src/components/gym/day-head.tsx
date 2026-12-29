"use client";

import { Button, Input, Label } from "@anbase/components";
import { cn } from "@anbase/ui";
import { GYM_LIMITS, type Weekday } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";
import type { PlanDay } from "@/features/gym/api";
import { useSaveDay } from "@/features/gym/hooks";
import { Eyebrow } from "./screen";
import { GYM_TONE } from "./tone";

export interface DayHeadProps {
  readonly planId: string;
  readonly weekday: Weekday;
  readonly day: PlanDay | null;
  readonly children: ReactNode;
}

/** The weekday's name in the plan, and whether it trains or rests; saving adds the day if needed. */
export function DayHead({ planId, weekday, day, children }: DayHeadProps) {
  const t = useTranslations("gym");
  const id = useId();
  const save = useSaveDay();
  const [label, setLabel] = useState(day?.label ?? "");
  const rest = day?.rest ?? false;
  const saveDay = (nextRest: boolean) =>
    save.mutate({ planId, weekday, label: label.trim(), rest: nextRest });
  return (
    <div className="flex flex-col gap-3">
      <Eyebrow>{t(`weekdays.${weekday}`)}</Eyebrow>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <Label className="text-muted-foreground text-xs" htmlFor={id}>
            {t("planner.dayLabel")}
          </Label>
          <Input
            className="h-10 font-bold text-xl"
            id={id}
            maxLength={GYM_LIMITS.nameMax}
            onChange={(event) => setLabel(event.target.value)}
            placeholder={t("planner.dayLabelPlaceholder")}
            value={label}
          />
        </div>
        <Button
          disabled={save.isPending}
          onClick={() => saveDay(!rest)}
          size="lg"
          type="button"
          variant="secondary"
        >
          {t(rest ? "planner.makeTraining" : "planner.markRest")}
        </Button>
        <Button
          className={cn("rounded-xl", GYM_TONE.strong)}
          disabled={save.isPending}
          onClick={() => saveDay(rest)}
          size="lg"
          type="button"
        >
          {t(day === null ? "planner.addDay" : "planner.saveDay")}
        </Button>
      </div>
      {children}
      {save.isError ? (
        <p className="text-destructive text-sm" role="alert">
          {t("common.saveFailed")}
        </p>
      ) : null}
    </div>
  );
}
