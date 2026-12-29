"use client";

import { MOVES } from "@khizana/mini-app-client-call-practice";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useProgress, useResetProgress } from "@/features/practice/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";

export function ProgressView() {
  const t = useTranslations("practice.progress");
  const { workspace } = useWorkspace();
  const progress = useProgress(workspace.id);
  const reset = useResetProgress(workspace.id);
  const [confirming, setConfirming] = useState(false);

  if (progress.isPending) return <LoadingRegion label={t("loading")} />;
  if (progress.isError) {
    return <ErrorRegion error={progress.error} onRetry={() => progress.refetch()} />;
  }
  const { streak, sessionsCompleted, dueNow, moveStrength } = progress.data;
  const strength = Object.entries(moveStrength).sort((a, b) => a[1] - b[1]);
  return (
    <>
      <div className="ccp-stack">
        <p className="ccp-eyebrow">{t("kicker")}</p>
        <h2 className="ccp-title">{t("title")}</h2>
      </div>
      <div className="ccp-row">
        {(
          [
            ["streak", streak],
            ["sessions", sessionsCompleted],
            ["due", dueNow],
          ] as const
        ).map(([key, value]) => (
          <div className="ccp-card" key={key}>
            <p className="ccp-eyebrow">{t(`labels.${key}`)}</p>
            <p className="ccp-title">{value}</p>
          </div>
        ))}
      </div>
      <div className="ccp-card" style={{ flex: "none" }}>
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
      <div className="ccp-actions">
        {confirming ? (
          <>
            <button
              className="ccp-btn small"
              disabled={reset.isPending}
              onClick={async () => {
                await reset.mutateAsync();
                setConfirming(false);
              }}
              type="button"
            >
              {t("confirmReset")}
            </button>
            <button className="ccp-btn small" onClick={() => setConfirming(false)} type="button">
              {t("cancel")}
            </button>
          </>
        ) : (
          <button className="ccp-btn small" onClick={() => setConfirming(true)} type="button">
            {t("reset")}
          </button>
        )}
      </div>
    </>
  );
}
