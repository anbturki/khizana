"use client";

import { type Call, MOVES, SOURCES, type WordState } from "@khizana/mini-app-client-call-practice";
import type { ReactNode } from "react";

type Reply = Call["replies"][number];
export type KeyPhrase = Reply["keyPhrases"][number];

export const MOVE_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  MOVES.map((move) => [move.id, move.label]),
);

export function moveOf(id: string) {
  return MOVES.find((move) => move.id === id);
}

export function MoveChip({ id }: { id: string }) {
  return <span className="ccp-chip move">{MOVE_LABELS[id] ?? id}</span>;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="ccp-avatar">
      {initials(name)}
    </span>
  );
}

export function replyTextOf(reply: Reply): string {
  return reply.segments.map((segment) => segment.text).join(" ");
}

/** The suggested reply with each key phrase marked where it occurs. */
export function Highlighted({ text, phrases }: { text: string; phrases: readonly KeyPhrase[] }) {
  const ranges: [number, number][] = [];
  for (const phrase of phrases) {
    const at = text.indexOf(phrase.phrase);
    if (at >= 0) ranges.push([at, at + phrase.phrase.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const parts: ReactNode[] = [];
  let pos = 0;
  for (const [start, end] of ranges) {
    if (start < pos) continue;
    parts.push(text.slice(pos, start));
    parts.push(
      <b key={start} style={{ color: "var(--ccp-amber)", fontWeight: "inherit" }}>
        {text.slice(start, end)}
      </b>,
    );
    pos = end;
  }
  parts.push(text.slice(pos));
  return <>{parts}</>;
}

export function PhraseList({
  phrases,
  hedgeLabel,
  hedgeTitle,
}: {
  phrases: readonly KeyPhrase[];
  hedgeLabel: string;
  hedgeTitle: string;
}) {
  if (phrases.length === 0) return null;
  return (
    <ul className="ccp-notes">
      {phrases.map((phrase) => (
        <li key={`${phrase.phrase}:${phrase.meaning}`}>
          <b>{phrase.phrase}</b> {phrase.meaning}
          {phrase.hedge === undefined ? null : (
            <span className="ccp-chip warn" style={{ marginInlineStart: 8 }} title={hedgeTitle}>
              {hedgeLabel}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function WordsView({
  words,
  states,
}: {
  words: readonly string[];
  states: readonly WordState[];
}) {
  return (
    <>
      {words.map((word, index) => (
        // The same word can repeat, so the position is the identity.
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list shown once, never reordered
        <span key={index}>
          <span className={`w ${states[index] ?? "ok"}`}>{word}</span>{" "}
        </span>
      ))}
    </>
  );
}

export function SourceLinks({ keys }: { keys: readonly string[] }) {
  const found = keys.flatMap((key) => {
    const source = SOURCES.find((candidate) => candidate.key === key);
    return source === undefined ? [] : [source];
  });
  return (
    <>
      {found.map((source, index) => (
        <span key={source.key}>
          {index === 0 ? "" : " · "}
          <a href={source.url} rel="noopener noreferrer" target="_blank">
            {source.name}
          </a>{" "}
          ({source.publisher})
        </span>
      ))}
    </>
  );
}

export function speak(text: string): void {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Speech is a convenience; a browser without it just has no Listen button.
  }
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** The moves a call practises, least common first, as the home list shows them. */
export function practiceLine(call: Call, frequency: Readonly<Record<string, number>>): string {
  const seen: string[] = [];
  for (const reply of call.replies) {
    for (const segment of reply.segments) if (!seen.includes(segment.move)) seen.push(segment.move);
  }
  seen.sort((a, b) => (frequency[a] ?? 0) - (frequency[b] ?? 0));
  const labels = seen.slice(0, 4).map((id) => MOVE_LABELS[id] ?? id);
  const more = seen.length > 4 ? ` · +${seen.length - 4} more` : "";
  return `${labels.join(" · ")}${more}`;
}

export function moveFrequency(calls: readonly Call[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const call of calls) {
    for (const reply of call.replies) {
      for (const segment of reply.segments) counts[segment.move] = (counts[segment.move] ?? 0) + 1;
    }
  }
  return counts;
}
