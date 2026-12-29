"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { GYM_PARAMS, GYM_VIEW, gymHref, NEW_EXERCISE } from "@/features/gym/params";
import { useOverlay } from "@/lib/use-overlay";
import { GYM_TONE } from "./tone";

/** A fresh install: nothing is seeded, so the member starts by making a plan or an exercise. */
export function FirstRun({ base }: { base: string }) {
  const t = useTranslations("gym.firstRun");
  const form = useOverlay(GYM_PARAMS.exerciseForm);
  return (
    <EmptyRegion
      action={
        <div className="flex w-full max-w-xs flex-col gap-2.5">
          <Button asChild className={cn("h-13 rounded-2xl text-base", GYM_TONE.strong)} size="lg">
            <Link href={gymHref(base, GYM_VIEW.planner)}>{t("createPlan")}</Link>
          </Button>
          <Button
            className="h-13 rounded-2xl text-base"
            onClick={() => form.open(NEW_EXERCISE)}
            size="lg"
            type="button"
            variant="secondary"
          >
            {t("addExercise")}
          </Button>
        </div>
      }
      description={t("text")}
      title={t("title")}
    />
  );
}
