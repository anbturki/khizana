"use client";

import { LESSON_STEPS, PASS_MARKS } from "@khizana/mini-app-client-call-practice";
import { Check, Lock } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useCallLibrary, useProgress } from "@/features/practice/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { callStatus, currentStep, nextOnPath, stepDone } from "./path-model";
import { VIEWS, viewHref } from "./practice-links";

export function PathView({ base, callId }: { base: string; callId: string | null }) {
  const t = useTranslations("practice.path");
  const { workspace } = useWorkspace();
  const library = useCallLibrary(workspace.id);
  const progress = useProgress(workspace.id);

  if (library.isPending || progress.isPending) return <LoadingRegion label={t("loading")} />;
  if (library.isError) {
    return <ErrorRegion error={library.error} onRetry={() => library.refetch()} />;
  }
  const calls = library.data.items;
  const path = progress.data?.path ?? {};
  const upNext = nextOnPath(calls, path)?.call.id;
  const selected = calls.find((c) => c.id === (callId ?? upNext)) ?? calls[0];
  const selectedIndex = selected === undefined ? -1 : calls.indexOf(selected);
  const status = selectedIndex < 0 ? "locked" : callStatus(calls, path, selectedIndex);
  const entry = selected === undefined ? undefined : path[selected.id];
  const current = currentStep(entry);
  const next = calls[selectedIndex + 1];

  return (
    <>
      <div className="ccp-stack">
        <p className="ccp-eyebrow">{t("kicker")}</p>
        <h2 className="ccp-title">{t("title")}</h2>
      </div>
      <div className="ccp-path">
        <div className="ccp-calls">
          {calls.map((call, i) => {
            const state = callStatus(calls, path, i);
            return (
              <Link
                aria-current={call.id === selected?.id ? "true" : undefined}
                className="ccp-call"
                href={viewHref(base, VIEWS.path, { call: call.id })}
                key={call.id}
              >
                <span className="name">
                  <b>{call.topic}</b>
                  <span>
                    {t("callMeta", { count: call.replies.length, client: call.clientName })}
                  </span>
                </span>
                <span
                  className={`ccp-chip ${state === "passed" ? "ok" : state === "inProgress" ? "warn" : ""}`}
                >
                  {state === "locked" ? <Lock aria-hidden size={12} /> : null}
                  {t(`status.${state}`)}
                </span>
              </Link>
            );
          })}
          <p className="ccp-note">{t("unlockRule")}</p>
        </div>
        {selected === undefined ? null : (
          <div className="ccp-detail">
            <div className="ccp-stack">
              <h3 style={{ fontSize: 20, color: "var(--ccp-white)" }}>{selected.topic}</h3>
              <p className="ccp-note">
                {selected.clientName}, {selected.clientRole}
              </p>
            </div>
            <div className="ccp-steps">
              {LESSON_STEPS.map((step, i) => {
                const done = stepDone(entry, step);
                const now = status !== "locked" && status !== "passed" && i === current.index;
                return (
                  <span className={`ccp-step${done ? " done" : now ? " now" : ""}`} key={step}>
                    {done ? (
                      <Check aria-hidden size={14} />
                    ) : status === "locked" ? (
                      <Lock aria-hidden size={14} />
                    ) : null}
                    {t(`steps.${step}.name`)}
                  </span>
                );
              })}
            </div>
            <div className="ccp-card" style={{ flex: "none" }}>
              <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ccp-white)" }}>
                {t("stepTitle", {
                  number: current.index + 1,
                  step: t(`steps.${current.step}.name`),
                })}
              </p>
              <p className="ccp-text">
                {t(`steps.${current.step}.text`, {
                  count: selected.replies.length,
                  mark: PASS_MARKS.levelUp,
                })}
              </p>
              <div className="ccp-actions">
                {status === "locked" ? (
                  <span className="ccp-chip">
                    <Lock aria-hidden size={12} />
                    {t("status.locked")}
                  </span>
                ) : (
                  <Link
                    className="ccp-btn primary"
                    href={viewHref(base, VIEWS.lesson, { call: selected.id, step: current.step })}
                  >
                    {status === "passed" ? t("again") : t("continue")}
                  </Link>
                )}
              </div>
            </div>
            <p className="ccp-note">
              {t("checkpoint", {
                count: selected.replies.length,
                mark: PASS_MARKS.checkpoint,
                next: next?.topic ?? t("nothingNext"),
              })}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
