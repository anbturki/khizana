"use client";

import { useTranslations } from "next-intl";
import { greetingName } from "@/features/home/greeting";
import { useDayPeriod } from "@/features/home/use-day-period";
import { useWorkspace } from "@/features/workspaces/workspace-context";

const WELCOME = "welcome";

export function Greeting() {
  const t = useTranslations("home.greeting");
  const { user } = useWorkspace();
  const period = useDayPeriod() ?? WELCOME;
  return (
    <h1 className="font-bold text-[1.75rem] tracking-tight md:text-[2.125rem]">
      {t(period, { name: greetingName(user.name, user.email) })}
    </h1>
  );
}
