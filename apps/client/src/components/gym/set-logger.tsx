"use client";

import { Button, Input, Label } from "@anbase/components";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { TodayEntry } from "@/features/gym/api";
import { useDayHistory, useLogSet, useRemoveSet } from "@/features/gym/hooks";
import { readMeasure } from "@/features/gym/measure";
import { LoggedSets } from "./logged-sets";
import { useGymLabels } from "./use-gym-labels";

export const SET_LOGGER_ID = "gym-set-logger";

export interface SetLoggerProps {
  readonly entry: TodayEntry;
  readonly date: string;
  readonly onClose: () => void;
}

export function SetLogger({ entry, date, onClose }: SetLoggerProps) {
  const t = useTranslations("gym.logger");
  const labels = useGymLabels();
  const fieldId = useId();
  const history = useDayHistory(date);
  const logSet = useLogSet();
  const removeSet = useRemoveSet();
  const [amount, setAmount] = useState(String(entry.target?.reps ?? entry.target?.seconds ?? ""));
  const [weight, setWeight] = useState(entry.target?.weight?.toString() ?? "");
  const [invalid, setInvalid] = useState(false);
  const sets =
    history.data?.sessions
      .flatMap((session) => session.entries)
      .find((logged) => logged.exerciseId === entry.exerciseId)?.sets ?? [];
  const next = sets.length + 1;
  const planned = entry.target?.sets;
  const total = Math.max(planned ?? next, next);
  const position =
    planned === undefined || next > planned
      ? t("set", { number: next })
      : t("setOf", { number: next, total });

  function submit() {
    const measure = readMeasure(entry.unit, { amount, weight });
    setInvalid(measure === null);
    if (measure === null) return;
    logSet.mutate({ date, exerciseId: entry.exerciseId, itemId: entry.itemId, ...measure });
  }

  return (
    <section
      aria-label={entry.exerciseName}
      className="flex flex-col gap-3 rounded-2xl bg-card p-4"
      id={SET_LOGGER_ID}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{entry.exerciseName}</h3>
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground text-sm">{position}</span>
          <Button
            aria-label={t("close")}
            onClick={onClose}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden />
          </Button>
        </div>
      </div>
      <LoggedSets
        next={next}
        onRemove={(setId) => removeSet.mutate({ date, exerciseId: entry.exerciseId, setId })}
        sets={sets}
        total={total}
      />
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-1 flex-col gap-1">
          <Label className="text-muted-foreground text-xs" htmlFor={`${fieldId}-amount`}>
            {labels.amountLabel(entry.unit)}
          </Label>
          <Input
            id={`${fieldId}-amount`}
            inputMode="numeric"
            onChange={(e) => setAmount(e.target.value)}
            size="lg"
            value={amount}
          />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <Label className="text-muted-foreground text-xs" htmlFor={`${fieldId}-weight`}>
            {t("weight")}
          </Label>
          <Input
            id={`${fieldId}-weight`}
            inputMode="decimal"
            onChange={(e) => setWeight(e.target.value)}
            size="lg"
            value={weight}
          />
        </div>
        <Button disabled={logSet.isPending} size="lg" type="submit">
          {t("log")}
        </Button>
      </form>
      <p aria-live="polite" className="text-destructive text-sm empty:hidden">
        {invalid ? t("invalid") : null}
        {logSet.isError ? t("failed") : null}
        {removeSet.isError ? t("removeFailed") : null}
      </p>
    </section>
  );
}
