"use client";

import { MOVES } from "@khizana/mini-app-client-call-practice";
import { Flame, Play } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import {
  useCallLibrary,
  useLoadStarterCalls,
  useProgress,
  useToday,
} from "@/features/practice/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { nextOnPath } from "./path-model";
import { VIEWS, viewHref } from "./practice-links";

const BAR_ROWS = 6;

export function TodayView({ base }: { base: string }) {
  const t = useTranslations("practice.today");
  const format = useFormatter();
  const { workspace } = useWorkspace();
  const library = useCallLibrary(workspace.id);
  const today = useToday(workspace.id);
  const progress = useProgress(workspace.id);
  const starter = useLoadStarterCalls(workspace.id);

  if (library.isPending || today.isPending || progress.isPending) {
    return <LoadingRegion label={t("loading")} />;
  }
  if (library.isError) {
    return <ErrorRegion error={library.error} onRetry={() => library.refetch()} />;
  }
  const calls = library.data.items;
  if (calls.length === 0) {
    return (
      <div className="ccp-card" style={{ flex: "none" }}>
        <h2 className="ccp-title">{t("emptyTitle")}</h2>
        <p className="ccp-text">{t("emptyText")}</p>
        <div className="ccp-actions">
          <button
            className="ccp-btn primary"
            disabled={starter.isPending}
            onClick={() => starter.mutate()}
            type="button"
          >
            {t("loadStarter")}
          </button>
        </div>
        {starter.isError ? <p className="ccp-hint">{t("loadFailed")}</p> : null}
      </div>
    );
  }
  const session = today.data?.session;
  const streak = progress.data?.streak ?? 0;
  const strength = Object.entries(progress.data?.moveStrength ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, BAR_ROWS);
  const next = nextOnPath(calls, progress.data?.path ?? {});
  const count = session?.items.length ?? 0;
  const mix = session?.mix ?? { overdue: 0, weak: 0, fresh: 0 };
  const cta = session?.completed
    ? t("ctaDone")
    : session?.round1Done
      ? t("ctaRound2")
      : t("ctaRound1");

  return (
    <>
      <div className="ccp-head">
        <div className="ccp-stack">
          <p className="ccp-eyebrow">
            {format.dateTime(new Date(), { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h2 className="ccp-title">{t("title", { count })}</h2>
        </div>
        <div className="ccp-streak">
          <Flame aria-hidden size={22} />
          <b>{streak}</b>
          <span>{t("streak", { count: streak })}</span>
        </div>
      </div>

      <div className="ccp-row">
        <div className="ccp-card">
          <p className="ccp-eyebrow">{t("chosen")}</p>
          <div className="ccp-chips">
            <span className="ccp-chip bad">{t("overdue", { count: mix.overdue })}</span>
            <span className="ccp-chip warn">{t("weak", { count: mix.weak })}</span>
            <span className="ccp-chip">{t("fresh", { count: mix.fresh })}</span>
          </div>
          <p className="ccp-text">{t("chosenText")}</p>
          <div className="ccp-actions">
            <Link className="ccp-btn primary" href={viewHref(base, VIEWS.daily)}>
              <Play aria-hidden size={18} />
              {cta}
            </Link>
          </div>
        </div>
        <div className="ccp-card">
          <p className="ccp-eyebrow">{t("twoRounds")}</p>
          <div className="ccp-line">
            <span className="ccp-round-badge on">1</span>
            <span>{t("round1")}</span>
          </div>
          <div className="ccp-line">
            <span className="ccp-round-badge">2</span>
            <span>{t("round2")}</span>
          </div>
          <p className="ccp-note">{t("reminder")}</p>
        </div>
      </div>

      <div className="ccp-row">
        <div className="ccp-card wide">
          <p className="ccp-eyebrow">{t("strength")}</p>
          {strength.length === 0 ? (
            <p className="ccp-text">{t("strengthEmpty")}</p>
          ) : (
            <div className="ccp-bars">
              {strength.map(([move, pct]) => (
                <div className="ccp-bar-row" key={move}>
                  <span>{MOVES.find((m) => m.id === move)?.label ?? move}</span>
                  <span className="ccp-track">
                    <span className="ccp-fill" style={{ width: `${pct}%` }} />
                  </span>
                  <span>{pct}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="ccp-card narrow">
          <p className="ccp-eyebrow">{t("nextPath")}</p>
          {next === null ? (
            <p className="ccp-text">{t("pathDone")}</p>
          ) : (
            <>
              <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ccp-white)" }}>
                {next.call.topic}
              </p>
              <p className="ccp-note">
                {t("lesson", {
                  number: next.index + 1,
                  total: 5,
                  step: t(`steps.${next.step}`),
                })}
              </p>
              <span className="ccp-track">
                <span className="ccp-fill" style={{ width: `${(next.index / 5) * 100}%` }} />
              </span>
              <div className="ccp-actions">
                <Link
                  className="ccp-btn"
                  href={viewHref(base, VIEWS.lesson, { call: next.call.id, step: next.step })}
                >
                  {t("continue")}
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
