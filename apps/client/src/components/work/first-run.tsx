"use client";

import { Button } from "@anbase/components";
import { cn } from "@anbase/ui";
import { useTranslations } from "next-intl";
import { EmptyRegion } from "@/components/states/empty-region";
import { WORK_PARAMS } from "@/features/work/params";
import { useOverlay } from "@/lib/use-overlay";
import { WORK_TONE } from "./tone";

/** A fresh install: nothing is seeded, so the member starts by making a project. */
export function FirstRun() {
  const t = useTranslations("work.firstRun");
  const form = useOverlay(WORK_PARAMS.newProject);
  return (
    <EmptyRegion
      action={
        <Button className={cn(WORK_TONE.strong)} onClick={() => form.open()} type="button">
          {t("createProject")}
        </Button>
      }
      description={t("text")}
      title={t("title")}
    />
  );
}
