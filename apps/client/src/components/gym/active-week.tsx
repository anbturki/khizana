"use client";

import { Button } from "@anbase/components";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { usePlan } from "@/features/gym/hooks";
import { localWeekday } from "@/features/gym/local-date";
import { GYM_PARAMS, GYM_VIEW, gymHref } from "@/features/gym/params";
import { weekSlots } from "@/features/gym/week";
import { Screen, ScreenHead } from "./screen";
import { WeekDayRow } from "./week-day-row";
import { WeekStrip } from "./week-strip";

export interface ActiveWeekProps {
  readonly base: string;
  readonly planId: string;
}

export function ActiveWeek({ base, planId }: ActiveWeekProps) {
  const t = useTranslations("gym.week");
  const plan = usePlan(planId);
  const [today] = useState(() => localWeekday(new Date()));
  if (plan.isPending) return <LoadingRegion label={t("loading")} />;
  if (plan.isError) return <ErrorRegion error={plan.error} onRetry={() => plan.refetch()} />;

  const slots = weekSlots(plan.data.plan.days);
  const dayHref = (weekday: string) =>
    gymHref(base, GYM_VIEW.planner, { [GYM_PARAMS.plan]: planId, [GYM_PARAMS.day]: weekday });
  return (
    <Screen>
      <ScreenHead
        actions={
          <Button asChild size="lg" type="button">
            <Link href={gymHref(base, GYM_VIEW.planner, { [GYM_PARAMS.plan]: planId })}>
              {t("edit")}
            </Link>
          </Button>
        }
        eyebrow={t("activePlan")}
        title={plan.data.plan.name}
      />
      <WeekStrip slots={slots} today={today} />
      <ul className="flex flex-col gap-2.5">
        {slots.map((slot) => (
          <WeekDayRow
            href={dayHref(slot.weekday)}
            key={slot.weekday}
            slot={slot}
            today={slot.weekday === today}
          />
        ))}
      </ul>
    </Screen>
  );
}
