"use client";

import { Button } from "@anbase/components";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { usePlans, useToday } from "@/features/gym/hooks";
import { localDate } from "@/features/gym/local-date";
import { GYM_VIEW, gymHref } from "@/features/gym/params";
import { FirstRun } from "./first-run";
import { TodayWorkout } from "./today-workout";

export function TodayView({ base }: { base: string }) {
  const t = useTranslations("gym.today");
  const [date] = useState(() => localDate(new Date()));
  const today = useToday(date);
  const plans = usePlans();

  if (today.isPending || plans.isPending) return <LoadingRegion label={t("loading")} />;
  if (today.isError) return <ErrorRegion error={today.error} onRetry={() => today.refetch()} />;
  if (plans.isError) return <ErrorRegion error={plans.error} onRetry={() => plans.refetch()} />;

  const view = today.data;
  const planHref = gymHref(base, GYM_VIEW.planner);
  const editPlan = (
    <Button asChild type="button">
      <Link href={planHref}>{t("editPlan")}</Link>
    </Button>
  );
  if (view.plan === null && plans.data.plans.length === 0) return <FirstRun base={base} />;
  if (view.plan === null) {
    return (
      <EmptyRegion action={editPlan} description={t("noActive.text")} title={t("noActive.title")} />
    );
  }
  if (view.rest) {
    return <EmptyRegion description={t("rest.text")} title={view.dayLabel || t("rest.title")} />;
  }
  if (view.progress.total === 0) {
    return <EmptyRegion action={editPlan} description={t("empty.text")} title={t("empty.title")} />;
  }
  return <TodayWorkout date={date} view={view} />;
}
