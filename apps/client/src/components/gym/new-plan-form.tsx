"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useSavePlan } from "@/features/gym/hooks";
import { GYM_PARAMS, GYM_VIEW, gymHref } from "@/features/gym/params";
import { NameCreateForm } from "./name-create-form";

/** Names a new plan and opens it in the builder; a new plan is not active until chosen. */
export function NewPlanForm({ base }: { base: string }) {
  const t = useTranslations("gym.planner");
  const router = useRouter();
  const save = useSavePlan();
  return (
    <div className="w-full max-w-sm text-start">
      <NameCreateForm
        failed={save.isError}
        label={t("newPlanLabel")}
        onCreate={async (name) => {
          const { plan } = await save.mutateAsync({ name });
          router.push(gymHref(base, GYM_VIEW.planner, { [GYM_PARAMS.plan]: plan.id }));
        }}
        pending={save.isPending}
        placeholder={t("newPlanPlaceholder")}
      />
    </div>
  );
}
