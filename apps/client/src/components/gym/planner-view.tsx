"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyRegion } from "@/components/states/empty-region";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { usePlans } from "@/features/gym/hooks";
import { localWeekday } from "@/features/gym/local-date";
import { GYM_PARAMS, readId, readSection, readWeekday } from "@/features/gym/params";
import { useOverlay } from "@/lib/use-overlay";
import { NewPlanForm } from "./new-plan-form";
import { PlanBuilder } from "./plan-builder";

export function PlannerView({ base }: { base: string }) {
  const t = useTranslations("gym.planner");
  const plans = usePlans();
  const section = useOverlay(GYM_PARAMS.section);
  const [today] = useState(() => localWeekday(new Date()));
  if (plans.isPending) return <LoadingRegion label={t("loading")} />;
  if (plans.isError) return <ErrorRegion error={plans.error} onRetry={() => plans.refetch()} />;

  const list = plans.data.plans;
  if (list.length === 0) {
    return (
      <EmptyRegion
        action={<NewPlanForm base={base} />}
        description={t("emptyText")}
        title={t("emptyTitle")}
      />
    );
  }
  const params = section.params;
  const wanted = readId(params, GYM_PARAMS.plan);
  const chosen =
    list.find((plan) => plan.id === wanted) ?? list.find((plan) => plan.active) ?? list[0];
  if (chosen === undefined) return null;
  return (
    <PlanBuilder
      base={base}
      onSection={(next) => section.replace(next)}
      planId={chosen.id}
      plans={list}
      section={readSection(params)}
      weekday={readWeekday(params) ?? today}
    />
  );
}
