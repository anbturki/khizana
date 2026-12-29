"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import type { Weekday } from "@khizana/mini-app-gym";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import type { PlanSummary, PlanView } from "@/features/gym/api";
import { useSetActivePlan } from "@/features/gym/hooks";
import { GYM_PARAMS, GYM_VIEW, type GymLinkParams, gymHref } from "@/features/gym/params";
import { weekSlots } from "@/features/gym/week";
import { NewPlanForm } from "./new-plan-form";
import { Eyebrow } from "./screen";
import { GYM_TONE } from "./tone";
import { useGymLabels } from "./use-gym-labels";

export interface PlannerAsideProps {
  readonly base: string;
  readonly plans: readonly PlanSummary[];
  readonly plan: PlanView;
  readonly weekday: Weekday;
}

const NAV_LINK =
  "flex min-h-9 items-center justify-between gap-2 rounded-lg px-3 font-semibold text-sm";

export function PlannerAside({ base, plans, plan, weekday }: PlannerAsideProps) {
  const t = useTranslations("gym");
  const labels = useGymLabels();
  const activate = useSetActivePlan();
  const link = (params: GymLinkParams) => gymHref(base, GYM_VIEW.planner, params);
  const tone = (current: boolean) => (current ? GYM_TONE.soft : "hover:bg-background/60");
  return (
    <>
      <div className="flex flex-col gap-1">
        <Eyebrow>{t("planner.eyebrow")}</Eyebrow>
        <span className="font-bold text-xl">{plan.name}</span>
        {plan.active ? (
          <span className="text-ink-amber text-sm">{t("planner.isActive")}</span>
        ) : (
          <Button
            className="mt-2"
            disabled={activate.isPending}
            onClick={() => activate.mutate(plan.id)}
            type="button"
            variant="outline"
          >
            {t("planner.setActive")}
          </Button>
        )}
      </div>
      <nav aria-label={t("planner.daysLabel")} className="flex flex-col gap-1">
        {weekSlots(plan.days).map(({ weekday: slot, day }) => (
          <Link
            aria-current={slot === weekday ? "page" : undefined}
            className={cn(NAV_LINK, FOCUS_RING, tone(slot === weekday))}
            href={link({ [GYM_PARAMS.plan]: plan.id, [GYM_PARAMS.day]: slot })}
            key={slot}
          >
            <span>{t(`weekdaysShort.${slot}`)}</span>
            <span className="truncate font-normal text-[13px] opacity-80">
              {labels.dayTitle(day)}
            </span>
          </Link>
        ))}
      </nav>
      {plans.length > 1 ? (
        <nav aria-label={t("planner.plansLabel")} className="flex flex-col gap-1">
          <Eyebrow>{t("planner.plans")}</Eyebrow>
          {plans.map((other) => (
            <Link
              aria-current={other.id === plan.id ? "page" : undefined}
              className={cn(NAV_LINK, FOCUS_RING, tone(other.id === plan.id))}
              href={link({ [GYM_PARAMS.plan]: other.id, [GYM_PARAMS.day]: weekday })}
              key={other.id}
            >
              <span className="truncate">{other.name}</span>
              {other.active ? (
                <span className="font-normal text-[13px]">{t("planner.active")}</span>
              ) : null}
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-col gap-2">
        <Eyebrow>{t("planner.newPlan")}</Eyebrow>
        <NewPlanForm base={base} />
      </div>
    </>
  );
}
