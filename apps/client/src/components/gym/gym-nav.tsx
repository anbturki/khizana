import { cn } from "@anbase/ui";
import { CalendarDays, House, Library, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FOCUS_RING } from "@/components/layout/focus-ring";
import { GYM_VIEW, type GymView, gymHref } from "@/features/gym/params";
import { GYM_TONE } from "./tone";

interface NavEntry {
  readonly view: GymView;
  readonly icon: LucideIcon;
  readonly owns: readonly GymView[];
}

const NAV: readonly NavEntry[] = [
  { view: GYM_VIEW.today, icon: House, owns: [GYM_VIEW.today] },
  { view: GYM_VIEW.week, icon: CalendarDays, owns: [GYM_VIEW.week, GYM_VIEW.planner] },
  { view: GYM_VIEW.library, icon: Library, owns: [GYM_VIEW.library] },
];

export interface GymNavProps {
  readonly base: string;
  readonly view: GymView;
}

/** Bottom tabs on a phone, a side column on wider screens; the current tab changes tone only. */
export function GymNav({ base, view }: GymNavProps) {
  const t = useTranslations("gym.nav");
  return (
    <nav
      aria-label={t("label")}
      className="order-last flex shrink-0 gap-0.5 p-1 @3xl:order-first @3xl:w-52 @3xl:flex-col @3xl:p-4"
    >
      {NAV.map(({ view: target, icon: Icon, owns }) => {
        const current = owns.includes(view);
        return (
          <Link
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex min-h-9 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl font-semibold text-xs @3xl:flex-none @3xl:flex-row @3xl:justify-start @3xl:gap-3 @3xl:px-3 @3xl:text-sm",
              FOCUS_RING,
              current ? GYM_TONE.soft : "text-muted-foreground hover:text-foreground",
            )}
            href={gymHref(base, target)}
            key={target}
          >
            <Icon aria-hidden className="size-4" />
            {t(target)}
          </Link>
        );
      })}
    </nav>
  );
}
