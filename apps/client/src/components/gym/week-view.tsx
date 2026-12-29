"use client";

import { Button } from "@anbase/components";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { usePlans } from "@/features/gym/hooks";
import { GYM_VIEW, gymHref } from "@/features/gym/params";
import { ActiveWeek } from "./active-week";

export function WeekView({ base }: { base: string }) {
  const t = useTranslations("gym.week");
  const plans = usePlans();
  if (plans.isPending) return <LoadingRegion label={t("loading")} />;
  if (plans.isError) return <ErrorRegion error={plans.error} onRetry={() => plans.refetch()} />;

  const active = plans.data.plans.find((plan) => plan.active);
  if (active !== undefined) return <ActiveWeek base={base} planId={active.id} />;
  const none = plans.data.plans.length === 0;
  return (
    <EmptyRegion
      action={
        <Button asChild type="button">
          <Link href={gymHref(base, GYM_VIEW.planner)}>{t(none ? "create" : "choose")}</Link>
        </Button>
      }
      description={t(none ? "emptyText" : "noActiveText")}
      title={t(none ? "emptyTitle" : "noActiveTitle")}
    />
  );
}
