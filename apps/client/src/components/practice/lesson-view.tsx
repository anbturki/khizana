"use client";

import { LESSON_STEPS, type LessonStep, PASS_MARKS } from "@khizana/mini-app-client-call-practice";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useCallLibrary, useRecordLesson } from "@/features/practice/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { allReplyDrills, type Drill, moveDrills, phraseDrills } from "./drills";
import { VIEWS, viewHref } from "./practice-links";
import { average, RoundsRun } from "./rounds-run";

function isStep(value: string | null): value is LessonStep {
  return LESSON_STEPS.some((step) => step === value);
}

export function LessonView(props: {
  readonly base: string;
  readonly callId: string | null;
  readonly step: string | null;
}) {
  const t = useTranslations("practice.lesson");
  const path = useTranslations("practice.path");
  const { workspace } = useWorkspace();
  const library = useCallLibrary(workspace.id);
  const record = useRecordLesson(workspace.id);

  if (library.isPending) return <LoadingRegion label={t("loading")} />;
  if (library.isError) {
    return <ErrorRegion error={library.error} onRetry={() => library.refetch()} />;
  }
  const call = library.data.items.find((c) => c.id === props.callId);
  if (call === undefined || !isStep(props.step)) {
    return (
      <div className="ccp-card" style={{ flex: "none" }}>
        <p className="ccp-text">{t("notFound")}</p>
        <div className="ccp-actions">
          <Link className="ccp-btn" href={viewHref(props.base, VIEWS.path)}>
            {t("back")}
          </Link>
        </div>
      </div>
    );
  }
  const step = props.step;
  const drills: Drill[] =
    step === "phrases"
      ? phraseDrills(call)
      : step === "move"
        ? moveDrills(call)
        : allReplyDrills(call);
  const plan = step === "call" || step === "checkpoint" ? "recall" : "two";
  const back = viewHref(props.base, VIEWS.path, { call: call.id });
  const nextStep = LESSON_STEPS[LESSON_STEPS.indexOf(step) + 1];

  return (
    <RoundsRun
      allowPeek={step !== "checkpoint"}
      drills={drills}
      exitHref={back}
      finished={(result) => {
        const avg = average(result.scores) ?? 0;
        const checkpoint = step === "checkpoint";
        const passed = avg >= PASS_MARKS.checkpoint;
        return (
          <>
            <span className="ccp-eyebrow">{path(`steps.${step}.name`)}</span>
            <h2 className="ccp-title">{call.topic}</h2>
            <p className="ccp-score">
              <span className="num">{avg}%</span>
              <span
                className={`ccp-chip ${checkpoint ? (passed ? "ok" : "bad") : avg >= PASS_MARKS.levelUp ? "ok" : "warn"}`}
              >
                {checkpoint
                  ? passed
                    ? t("passed")
                    : t("notYet", { mark: PASS_MARKS.checkpoint })
                  : avg >= PASS_MARKS.levelUp
                    ? t("levelUp")
                    : t("again", { mark: PASS_MARKS.levelUp })}
              </span>
            </p>
            <div className="ccp-actions">
              {nextStep !== undefined && (checkpoint ? false : avg >= PASS_MARKS.levelUp) ? (
                <Link
                  className="ccp-btn primary"
                  href={viewHref(props.base, VIEWS.lesson, { call: call.id, step: nextStep })}
                >
                  {t("nextStep")}
                </Link>
              ) : null}
              <Link className="ccp-btn" href={back}>
                {t("back")}
              </Link>
            </div>
          </>
        );
      }}
      headline={(pos, total, drill) =>
        t("headline", { position: pos + 1, total, label: drill.label })
      }
      onFinish={(result) => {
        record.mutate({ callId: call.id, step, average: average(result.scores) ?? 0 });
      }}
      plan={plan}
    />
  );
}
