"use client";

import {
  diffWords,
  PASS_MARKS,
  type SegmentResult,
  scoreTone,
  segmentResults,
  segmentStatus,
  verdictText,
  type WordDiff,
} from "@khizana/mini-app-client-call-practice";
import { Check, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useCheckStructure, useSubmitAttempt } from "@/features/practice/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import type { Drill } from "./drills";
import { Avatar, Highlighted, MoveChip, moveOf, PhraseList, WordsView } from "./shared";
import { type PracticeMode, useSavedMode } from "./use-saved-mode";

export interface SessionResult {
  readonly scores: readonly number[];
  readonly segments: readonly (readonly SegmentResult[])[];
}

export interface PracticeSessionProps {
  readonly drills: readonly Drill[];
  /** 1 shows the reply while typing, 2 hides it, free lets the member choose. */
  readonly round: "free" | 1 | 2;
  readonly allowPeek: boolean;
  readonly badge: string;
  readonly headline: (position: number, total: number, drill: Drill) => string;
  readonly exitHref: string;
  readonly finishLabel: string;
  readonly onFinish: (result: SessionResult) => void;
  /** Where to begin when a round is picked up again. */
  readonly startIndex?: number;
}

type Stage = "typing" | "result";

const MAX_TEXTAREA_PX = 180;

function autosize(field: HTMLTextAreaElement): void {
  field.style.height = "auto";
  field.style.height = `${Math.min(field.scrollHeight, MAX_TEXTAREA_PX)}px`;
}

export function PracticeSession(props: PracticeSessionProps) {
  const { drills, round, allowPeek } = props;
  const t = useTranslations("practice.session");
  const { workspace } = useWorkspace();
  const [savedMode, setSavedMode] = useSavedMode();
  const submit = useSubmitAttempt(workspace.id);
  const check = useCheckStructure(workspace.id);
  const [idx, setIdx] = useState(props.startIndex ?? 0);
  const recall = round === "free" ? savedMode === "recall" : round === 2;
  const [stage, setStage] = useState<Stage>("typing");
  const [peek, setPeek] = useState(false);
  const [draft, setDraft] = useState("");
  const [diff, setDiff] = useState<WordDiff | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [segments, setSegments] = useState<SegmentResult[][]>([]);
  const [typed, setTyped] = useState("");
  const top = useRef<HTMLDivElement>(null);

  const drill = drills[idx];
  useEffect(() => {
    if (idx > 0) top.current?.scrollIntoView({ block: "start" });
  }, [idx]);
  if (drill === undefined) return null;
  const total = drills.length;
  const showTarget = !recall || peek;

  function reset(nextIdx: number) {
    setIdx(nextIdx);
    setDraft("");
    setTyped("");
    setDiff(null);
    setPeek(false);
    setStage("typing");
    check.reset();
  }

  function send() {
    const text = draft.trim();
    if (text === "" || drill === undefined) return;
    const result = diffWords(drill.target, text);
    setDiff(result);
    setTyped(text);
    setScores((all) => {
      const next = [...all];
      next[idx] = Math.max(next[idx] ?? 0, result.score);
      return next;
    });
    setSegments((all) => {
      const next = [...all];
      next[idx] = segmentResults(drill.segments, result);
      return next;
    });
    setStage("result");
    if (drill.reply !== null) {
      submit
        .mutateAsync({ ...drill.reply, mode: recall ? "recall" : "read_write", text })
        .catch(() => undefined);
    }
  }

  function chooseMode(mode: PracticeMode) {
    setSavedMode(mode);
    setPeek(false);
  }

  const result = stage === "result" && diff !== null ? diff : null;
  const last = idx === total - 1;
  const tone = result === null ? null : scoreTone(result);
  const toneText =
    result === null
      ? ""
      : result.exact
        ? t("toneExact")
        : result.score >= PASS_MARKS.levelUp
          ? t("toneLevelUp", { mark: PASS_MARKS.levelUp })
          : result.score >= 60
            ? t("toneClose", { mark: PASS_MARKS.levelUp })
            : t("toneLow");

  return (
    <>
      <div className="ccp-top" ref={top}>
        <div className="left">
          <span className="ccp-chip">{props.badge}</span>
          <span className="ccp-note">{props.headline(idx, total, drill)}</span>
        </div>
        <Link href={props.exitHref}>{t("pause")}</Link>
      </div>
      <div aria-hidden className="ccp-progress">
        {drills.map((entry, k) => (
          <i className={k < idx ? "done" : k === idx ? "now" : undefined} key={entry.id} />
        ))}
      </div>
      <div className="ccp-row" style={{ alignItems: "center" }}>
        <fieldset className="ccp-toggle">
          <legend className="sr-only">{t("mode")}</legend>
          <button
            aria-pressed={!recall}
            disabled={round !== "free"}
            onClick={() => chooseMode("copy")}
            type="button"
          >
            {t("copy")}
          </button>
          <button
            aria-pressed={recall}
            disabled={round !== "free"}
            onClick={() => chooseMode("recall")}
            type="button"
          >
            {t("recall")}
          </button>
        </fieldset>
        <span className="ccp-note">{recall ? t("recallHint") : t("copyHint")}</span>
      </div>

      <div className="ccp-thread">
        <div className="ccp-client">
          <Avatar name={drill.call.clientName} />
          <div className="ccp-bubble">
            <span className="who">
              {drill.reply === null
                ? drill.label
                : `${drill.call.clientName}, ${drill.call.clientRole}`}
            </span>
            <p className="say">{drill.prompt}</p>
          </div>
        </div>

        {result === null && showTarget ? (
          <div className="ccp-suggested">
            <span className="ccp-eyebrow">{t("suggested")}</span>
            {drill.segments.length > 1 ? (
              <div className="ccp-moves">
                {drill.segments.map((segment) => (
                  <span className="ccp-move-row" key={`${segment.move}:${segment.text}`}>
                    <MoveChip id={segment.move} />
                    <span>
                      <Highlighted phrases={drill.phrases} text={segment.text} />
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="ccp-move-row">
                {drill.segments[0] === undefined ? null : <MoveChip id={drill.segments[0].move} />}
                <span>
                  <Highlighted phrases={drill.phrases} text={drill.target} />
                </span>
              </p>
            )}
            <PhraseList
              hedgeLabel={t("hedge")}
              hedgeTitle={t("hedgeTitle")}
              phrases={drill.phrases}
            />
            {recall ? (
              <div className="ccp-actions">
                <button className="ccp-btn small" onClick={() => setPeek(false)} type="button">
                  {t("hideAgain")}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        {result === null && !showTarget ? (
          <div className="ccp-suggested">
            <span className="ccp-eyebrow">{t("hiddenTitle")}</span>
            <p className="ccp-text">{t("hidden")}</p>
            {allowPeek ? (
              <div className="ccp-actions">
                <button className="ccp-btn small" onClick={() => setPeek(true)} type="button">
                  {t("peek")}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {result === null ? (
        <div>
          <div className="ccp-composer">
            <label className="sr-only" htmlFor="ccp-reply">
              {t("typeReply")}
            </label>
            <textarea
              autoComplete="off"
              id="ccp-reply"
              onChange={(event) => {
                setDraft(event.currentTarget.value);
                autosize(event.currentTarget);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  send();
                }
              }}
              placeholder={t("typeReply")}
              rows={1}
              spellCheck={false}
              value={draft}
            />
            <button
              aria-label={t("send")}
              className="ccp-send"
              disabled={draft.trim() === ""}
              onClick={send}
              type="button"
            >
              <Check aria-hidden size={22} />
            </button>
          </div>
          <p className="ccp-hint" style={{ marginBlockStart: 8 }}>
            {t("shortcut")}
          </p>
        </div>
      ) : (
        <ResultBlocks
          check={check}
          diff={result}
          drill={drill}
          last={last}
          next={() => (last ? props.onFinish({ scores, segments }) : reset(idx + 1))}
          finishLabel={props.finishLabel}
          retry={() => reset(idx)}
          segments={segments[idx] ?? []}
          tone={tone ?? "bad"}
          toneText={toneText}
          typed={typed}
        />
      )}
    </>
  );
}

interface ResultBlocksProps {
  readonly drill: Drill;
  readonly diff: WordDiff;
  readonly segments: readonly SegmentResult[];
  readonly tone: "good" | "warn" | "bad";
  readonly toneText: string;
  readonly typed: string;
  readonly last: boolean;
  readonly finishLabel: string;
  readonly next: () => void;
  readonly retry: () => void;
  readonly check: ReturnType<typeof useCheckStructure>;
}

const TONE_CLASS = { good: "ok", warn: "warn", bad: "bad" } as const;

function ResultBlocks(props: ResultBlocksProps) {
  const t = useTranslations("practice.session");
  const { diff, drill, segments, check } = props;
  const weak = segments.find((segment) => segmentStatus(segment.ratio) !== "hit");
  const weakMove = weak === undefined ? undefined : moveOf(weak.move);
  const model: ReactNode =
    check.data === undefined ? null : (
      <div className="ccp-stack" style={{ gap: 10 }}>
        <ul className="ccp-check-list">
          {check.data.verdicts.map((v) => (
            <li key={v.criterion}>
              <span
                className={`ccp-chip ${v.verdict === "hit" ? "ok" : v.verdict === "partly" ? "warn" : "bad"}`}
              >
                {t(
                  `status.${v.verdict === "hit" ? "hit" : v.verdict === "partly" ? "part" : "miss"}`,
                )}
              </span>
              <b>{v.criterion}</b>
              <span>{v.note}</span>
            </li>
          ))}
        </ul>
        <p className="ccp-text">{check.data.coaching}</p>
      </div>
    );
  return (
    <>
      <div className="ccp-score">
        <span className="num">{diff.score}%</span>
        <div className="ccp-stack">
          <span
            className={`ccp-chip ${TONE_CLASS[props.tone]}`}
            style={{ alignSelf: "flex-start" }}
          >
            {props.toneText}
          </span>
          <span className="ccp-text">{t("scoreNote")}</span>
        </div>
      </div>
      <div className="ccp-card" style={{ flex: "none" }}>
        <span className="ccp-eyebrow">{t("youTyped")}</span>
        <p className="ccp-typed">
          <WordsView states={diff.typedStates} words={diff.typed} />
        </p>
        <p className="ccp-hint">{verdictText(diff)}</p>
        <span className="ccp-eyebrow">{t("suggested")}</span>
        <p className="ccp-typed">
          <WordsView states={diff.targetStates} words={diff.target} />
        </p>
        <p className="ccp-hint">{t("legend")}</p>
        <PhraseList hedgeLabel={t("hedge")} hedgeTitle={t("hedgeTitle")} phrases={drill.phrases} />
      </div>
      {segments.length === 0 ? null : (
        <div className="ccp-card" style={{ flex: "none" }}>
          <div className="ccp-line" style={{ color: "var(--ccp-amber)" }}>
            <ShieldCheck aria-hidden size={18} />
            <span className="ccp-eyebrow" style={{ color: "var(--ccp-amber)" }}>
              {t("structure")}
            </span>
            <span className="ccp-note">{t("structureNote")}</span>
          </div>
          <ul className="ccp-check-list">
            {segments.map((segment) => {
              const status = segmentStatus(segment.ratio);
              return (
                <li key={`${segment.move}:${segment.text}`}>
                  <span
                    className={`ccp-chip ${status === "hit" ? "ok" : status === "part" ? "warn" : "bad"}`}
                  >
                    {t(`status.${status}`)}
                  </span>
                  <MoveChip id={segment.move} />
                  <span>{segment.text}</span>
                </li>
              );
            })}
          </ul>
          <p className="ccp-text">
            {weakMove === undefined
              ? t("allMoves")
              : `${t("workOn")} ${weakMove.label}. ${weakMove.does} ${t("try")} ${weakMove.say}`}
          </p>
          <div className="ccp-actions">
            <button
              className="ccp-btn small"
              disabled={check.isPending || drill.reply === null}
              onClick={() => {
                if (drill.reply !== null) check.mutate({ ...drill.reply, text: props.typed });
              }}
              type="button"
            >
              {t("modelCheck")}
            </button>
          </div>
          {check.isError ? <p className="ccp-hint">{t("modelCheckOff")}</p> : null}
          {model}
        </div>
      )}
      <div className="ccp-actions">
        <button className="ccp-btn primary" onClick={props.next} type="button">
          {props.last ? props.finishLabel : t("nextReply")}
        </button>
        <button className="ccp-btn" onClick={props.retry} type="button">
          {t("tryAgain")}
        </button>
      </div>
    </>
  );
}
