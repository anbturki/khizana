"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import type { Drill } from "./drills";
import { PracticeSession, type SessionResult } from "./practice-session";

export function average(scores: readonly number[]): number | null {
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

export interface RoundsRunProps {
  readonly drills: readonly Drill[];
  /** `two`: shown, then hidden. `recall`: hidden only. */
  readonly plan: "two" | "recall";
  readonly allowPeek: boolean;
  readonly exitHref: string;
  readonly headline: (position: number, total: number, drill: Drill) => string;
  readonly onRound1Done?: () => void;
  readonly onFinish: (result: SessionResult) => void;
  readonly finished: (result: SessionResult, firstRound: SessionResult | null) => ReactNode;
  readonly startAt?: "r1" | "mid";
  /** The first reply not yet answered in each round. */
  readonly resume?: { readonly r1: number; readonly r2: number };
}

type Phase = "r1" | "mid" | "r2" | "done";

/** The shared two-round flow: round 1 types with the reply shown, round 2 from memory. */
export function RoundsRun(props: RoundsRunProps) {
  const t = useTranslations("practice.rounds");
  const [phase, setPhase] = useState<Phase>(
    props.plan === "recall" ? "r2" : (props.startAt ?? "r1"),
  );
  const [first, setFirst] = useState<SessionResult | null>(null);
  const [second, setSecond] = useState<SessionResult | null>(null);

  if (phase === "r1" || phase === "r2") {
    const round = phase === "r1" ? 1 : 2;
    return (
      <PracticeSession
        allowPeek={props.allowPeek}
        badge={props.plan === "recall" ? t("recallOnly") : t("roundOf", { round })}
        drills={props.drills}
        exitHref={props.exitHref}
        finishLabel={round === 1 && props.plan === "two" ? t("finishRound1") : t("finish")}
        headline={props.headline}
        key={phase}
        onFinish={(result) => {
          if (round === 1 && props.plan === "two") {
            setFirst(result);
            props.onRound1Done?.();
            setPhase("mid");
            return;
          }
          setSecond(result);
          props.onFinish(result);
          setPhase("done");
        }}
        round={round}
        startIndex={round === 1 ? props.resume?.r1 : props.resume?.r2}
      />
    );
  }

  if (phase === "mid") {
    const avg = average(first?.scores ?? []);
    return (
      <>
        <span className="ccp-eyebrow">{t("midKicker")}</span>
        <h2 className="ccp-title">{t("midTitle")}</h2>
        <p className="ccp-score">
          <span className="num">{avg === null ? "-" : `${avg}%`}</span>
        </p>
        <p className="ccp-text">{t("midText")}</p>
        <div className="ccp-actions">
          <button className="ccp-btn primary" onClick={() => setPhase("r2")} type="button">
            {t("startRound2")}
          </button>
          <Link className="ccp-btn" href={props.exitHref}>
            {t("later")}
          </Link>
        </div>
      </>
    );
  }

  return <>{second === null ? null : props.finished(second, first)}</>;
}
