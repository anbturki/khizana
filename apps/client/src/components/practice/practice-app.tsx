"use client";

import { PRACTICE_APP_ID } from "@khizana/mini-app-client-call-practice";
import { BookOpen, ChartColumn, Flame, Route, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { type ReadonlyURLSearchParams, usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useInstallations } from "@/features/apps/hooks";
import { isInstalled } from "@/features/apps/status";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { OVERLAY_PARAMS } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { DailyView } from "./daily-view";
import { LessonView } from "./lesson-view";
import { PathView } from "./path-view";
import { PlaybookView } from "./playbook-view";
import { CALL_PARAM, STEP_PARAM, VIEW_PARAM, VIEWS, viewHref } from "./practice-links";
import { ProgressView } from "./progress-view";
import { TodayView } from "./today-view";

const NAV = [
  { view: VIEWS.today, icon: Flame, owns: [VIEWS.today, VIEWS.daily] },
  { view: VIEWS.path, icon: Route, owns: [VIEWS.path, VIEWS.lesson] },
  { view: VIEWS.playbook, icon: BookOpen, owns: [VIEWS.playbook] },
  { view: VIEWS.progress, icon: ChartColumn, owns: [VIEWS.progress] },
] as const;

function screen(view: string, base: string, params: ReadonlyURLSearchParams) {
  switch (view) {
    case VIEWS.daily:
      return <DailyView base={base} />;
    case VIEWS.lesson:
      return (
        <LessonView base={base} callId={params.get(CALL_PARAM)} step={params.get(STEP_PARAM)} />
      );
    case VIEWS.path:
      return <PathView base={base} callId={params.get(CALL_PARAM)} />;
    case VIEWS.playbook:
      return <PlaybookView />;
    case VIEWS.progress:
      return <ProgressView />;
    default:
      return <TodayView base={base} />;
  }
}

function NotInstalled() {
  const t = useTranslations("practice.notInstalled");
  const addApps = useOverlay(OVERLAY_PARAMS.addApps);
  return (
    <div className="ccp">
      <div className="ccp-main ccp-center">
        <h2 className="ccp-title">{t("title")}</h2>
        <p className="ccp-note">{t("text")}</p>
        <button
          className="ccp-btn primary"
          onClick={() => addApps.open(PRACTICE_APP_ID)}
          type="button"
        >
          {t("action")}
        </button>
      </div>
    </div>
  );
}

export function PracticeApp() {
  const { workspace } = useWorkspace();
  const installations = useInstallations(workspace.id);
  const installed = installations.data?.data.some(
    (item) => item.app === PRACTICE_APP_ID && isInstalled(item),
  );
  if (installations.data !== undefined && installed !== true) return <NotInstalled />;
  return <InstalledApp />;
}

function InstalledApp() {
  const t = useTranslations("practice.nav");
  const base = usePathname();
  const params = useSearchParams();
  const view = params.get(VIEW_PARAM) ?? VIEWS.today;
  return (
    <div className="ccp">
      <nav aria-label={t("label")} className="ccp-nav">
        <p className="ccp-nav-title">{t("title")}</p>
        {NAV.map(({ view: id, icon: Icon, owns }) => (
          <Link
            aria-current={owns.some((own) => own === view) ? "page" : undefined}
            href={viewHref(base, id)}
            key={id}
          >
            <Icon aria-hidden size={18} />
            {t(id)}
          </Link>
        ))}
        <Link
          className="ccp-nav-end"
          href={`${viewHref(base, VIEWS.today)}?settings=notifications`}
        >
          <SlidersHorizontal aria-hidden size={18} />
          {t("settings")}
        </Link>
      </nav>
      <div className="ccp-main">{screen(view, base, params)}</div>
    </div>
  );
}
