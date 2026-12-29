"use client";

import { Button, Progress } from "@anbase/components";
import { cn } from "@anbase/ui";
import { useFormatter, useTranslations } from "next-intl";
import type { TodayView } from "@/features/gym/api";
import { useExercises, useFinishSession } from "@/features/gym/hooks";
import { muscleGroupNames } from "@/features/gym/library-filter";
import { dateAtNoon } from "@/features/gym/local-date";
import { GYM_PARAMS } from "@/features/gym/params";
import { percentDone } from "@/features/gym/week";
import { useOverlay } from "@/lib/use-overlay";
import { Chip, ChipRow } from "./chips";
import { Screen, ScreenHead } from "./screen";
import { SetLogger } from "./set-logger";
import { TodaySectionList } from "./today-section";
import { GYM_TONE } from "./tone";

export interface TodayWorkoutProps {
  readonly view: TodayView;
  readonly date: string;
}

export function TodayWorkout({ view, date }: TodayWorkoutProps) {
  const t = useTranslations("gym.today");
  const format = useFormatter();
  const exercises = useExercises().data?.exercises ?? [];
  const finish = useFinishSession();
  const item = useOverlay(GYM_PARAMS.item);
  const entries = view.sections.flatMap((section) => section.entries);
  const selected = entries.find((entry) => entry.itemId === item.params.get(GYM_PARAMS.item));
  const groups = muscleGroupNames(
    entries.map((entry) => entry.exerciseId),
    exercises,
  );
  const eyebrow = format.dateTime(dateAtNoon(view.date), {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <Screen>
      <ScreenHead eyebrow={eyebrow} title={view.dayLabel || t("untitled")}>
        <ChipRow>
          {groups.map((name, index) => (
            <Chip key={name} tone={index === 0 ? GYM_TONE.soft : undefined}>
              {name}
            </Chip>
          ))}
        </ChipRow>
      </ScreenHead>
      <div className="flex flex-col gap-2">
        <div className="flex justify-between gap-3 text-muted-foreground text-sm">
          <span>{t("progress", view.progress)}</span>
          <span className="truncate">{view.plan?.name}</span>
        </div>
        <Progress
          aria-label={t("progressLabel")}
          className="bg-muted *:bg-ink-amber"
          value={percentDone(view.progress)}
        />
      </div>
      <TodaySectionList
        date={date}
        onSelect={(itemId) => item.open(itemId)}
        sections={view.sections}
        selected={selected?.itemId ?? null}
      />
      {selected === undefined ? null : (
        <SetLogger date={date} entry={selected} key={selected.itemId} onClose={item.close} />
      )}
      {view.completed ? (
        <p
          className="rounded-2xl bg-tint-amber p-4 text-center font-semibold text-ink-amber"
          role="status"
        >
          {t("finished")}
        </p>
      ) : (
        <Button
          className={cn("h-13 rounded-2xl text-base", GYM_TONE.strong)}
          disabled={finish.isPending}
          onClick={() => finish.mutate({ date })}
          size="lg"
          type="button"
        >
          {t("finish")}
        </Button>
      )}
      {finish.isError ? (
        <p className="text-destructive text-sm" role="alert">
          {t("finishFailed")}
        </p>
      ) : null}
    </Screen>
  );
}
