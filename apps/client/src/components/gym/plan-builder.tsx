"use client";

import type { SectionKind, Weekday } from "@khizana/mini-app-gym";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import type { PlanSummary } from "@/features/gym/api";
import { usePlan } from "@/features/gym/hooks";
import { ExercisePicker } from "./exercise-picker";
import { PlannerAside } from "./planner-aside";
import { PlannerDay } from "./planner-day";

export interface PlanBuilderProps {
  readonly base: string;
  readonly plans: readonly PlanSummary[];
  readonly planId: string;
  readonly weekday: Weekday;
  readonly section: SectionKind;
  readonly onSection: (section: SectionKind) => void;
}

const COLUMN = "flex min-w-0 flex-col gap-6 px-5 py-6 lg:min-h-0 lg:overflow-auto lg:py-8";

/** Three columns on a wide screen (plan and days, the day, the library); one scroll on a phone. */
export function PlanBuilder({
  base,
  plans,
  planId,
  weekday,
  section,
  onSection,
}: PlanBuilderProps) {
  const t = useTranslations("gym.planner");
  const plan = usePlan(planId);
  if (plan.isPending) return <LoadingRegion label={t("loading")} />;
  if (plan.isError) return <ErrorRegion error={plan.error} onRetry={() => plan.refetch()} />;

  const view = plan.data.plan;
  const day = view.days.find((candidate) => candidate.weekday === weekday) ?? null;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
      <div className={`${COLUMN} shrink-0 bg-muted lg:w-60`}>
        <PlannerAside base={base} plan={view} plans={plans} weekday={weekday} />
      </div>
      <div className={`${COLUMN} lg:flex-1 lg:px-9`}>
        <PlannerDay
          day={day}
          onSection={onSection}
          plan={view}
          section={section}
          weekday={weekday}
        />
      </div>
      <div className={`${COLUMN} shrink-0 bg-muted lg:w-80`}>
        <ExercisePicker day={day} planId={view.id} section={section} weekday={weekday} />
      </div>
    </div>
  );
}
