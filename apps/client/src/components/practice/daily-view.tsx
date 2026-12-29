"use client";

import { itemId } from "@khizana/mini-app-client-call-practice";
import { Flame } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ErrorRegion } from "@/components/states/error-region";
import { LoadingRegion } from "@/components/states/loading-region";
import { useCallLibrary, useFinishRound, useProgress, useToday } from "@/features/practice/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { type Drill, replyDrills } from "./drills";
import { VIEWS, viewHref } from "./practice-links";
import { average, RoundsRun } from "./rounds-run";

function firstUnanswered(drills: readonly Drill[], answered: readonly string[]): number {
  const index = drills.findIndex(
    (drill) =>
      drill.reply === null || !answered.includes(itemId(drill.reply.callId, drill.reply.replyId)),
  );
  return index === -1 ? drills.length - 1 : index;
}

export function DailyView({ base }: { base: string }) {
  const t = useTranslations("practice.daily");
  const { workspace } = useWorkspace();
  const today = useToday(workspace.id);
  const library = useCallLibrary(workspace.id);
  const progress = useProgress(workspace.id);
  const finish = useFinishRound(workspace.id);
  const back = viewHref(base, VIEWS.today);

  if (today.isPending || library.isPending) return <LoadingRegion label={t("loading")} />;
  if (today.isError) return <ErrorRegion error={today.error} onRetry={() => today.refetch()} />;
  if (library.isError) {
    return <ErrorRegion error={library.error} onRetry={() => library.refetch()} />;
  }
  const { session } = today.data;
  const drills = replyDrills(library.data.items, session.items);
  const streak = progress.data?.streak ?? 0;

  if (drills.length === 0 || session.completed) {
    return (
      <div className="ccp-card" style={{ flex: "none" }}>
        <p className="ccp-text">{drills.length === 0 ? t("nothing") : t("doneAlready")}</p>
        <div className="ccp-actions">
          <Link className="ccp-btn" href={back}>
            {t("back")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <RoundsRun
      allowPeek
      drills={drills}
      exitHref={back}
      finished={(second, first) => {
        const a2 = average(second.scores);
        const a1 = average(first?.scores ?? []);
        const message =
          a2 === null ? "" : a2 >= 90 ? t("msgStrong") : a2 >= 70 ? t("msgGood") : t("msgHard");
        return (
          <>
            <span className="ccp-eyebrow">{t("doneKicker")}</span>
            <h2 className="ccp-title">{t("doneTitle")}</h2>
            <p className="ccp-score">
              <span className="num">{a2 === null ? "-" : `${a2}%`}</span>
              <span className="ccp-streak">
                <Flame aria-hidden size={18} />
                <b>{streak}</b>
                <span>{t("streak", { count: streak })}</span>
              </span>
            </p>
            <p className="ccp-text">
              {message}
              {a1 === null ? "" : ` ${t("round1Avg", { score: a1 })}`}
            </p>
            <div className="ccp-actions">
              <Link className="ccp-btn primary" href={back}>
                {t("doneForToday")}
              </Link>
            </div>
          </>
        );
      }}
      headline={(pos, total, drill) =>
        t("headline", { position: pos + 1, total, label: drill.label })
      }
      onFinish={() => finish.mutate(2)}
      onRound1Done={() => finish.mutate(1)}
      plan="two"
      resume={{
        r1: firstUnanswered(drills, session.answered.r1),
        r2: firstUnanswered(drills, session.answered.r2),
      }}
      startAt={session.round1Done ? "mid" : "r1"}
    />
  );
}
