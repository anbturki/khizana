export const WORD_STATES = ["ok", "near", "miss", "extra"] as const;
export type WordState = (typeof WORD_STATES)[number];

const APOSTROPHES = /[‘’]/g;
const NON_WORD = /[^a-z0-9'-]/g;
const EDGE_MARKS = /^['-]+|['-]+$/g;

function normWord(word: string): string {
  return word.toLowerCase().replace(APOSTROPHES, "'").replace(NON_WORD, "").replace(EDGE_MARKS, "");
}

function rawWord(word: string): string {
  return word.replace(APOSTROPHES, "'").replace(/[“”]/g, '"');
}

export function words(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((word) => word !== "" && normWord(word) !== "");
}

export interface WordDiff {
  readonly target: readonly string[];
  readonly typed: readonly string[];
  readonly targetStates: readonly WordState[];
  readonly typedStates: readonly WordState[];
  readonly matched: number;
  /** Words that match once case and punctuation are ignored, but not exactly. */
  readonly near: number;
  /** Percent of the longer text that matched in order; extra words cost. */
  readonly score: number;
  readonly exact: boolean;
}

/** Word by word, in order (longest common subsequence), ignoring case and punctuation. */
export function diffWords(targetText: string, typedText: string): WordDiff {
  const target = words(targetText);
  const typed = words(typedText);
  const n = target.length;
  const m = typed.length;
  const nt = target.map(normWord);
  const nu = typed.map(normWord);
  const table = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const cell = (i: number, j: number): number => table[i]?.[j] ?? 0;
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const row = table[i];
      if (row === undefined) continue;
      row[j] = nt[i] === nu[j] ? cell(i + 1, j + 1) + 1 : Math.max(cell(i + 1, j), cell(i, j + 1));
    }
  }
  const targetStates = new Array<WordState>(n).fill("miss");
  const typedStates = new Array<WordState>(m).fill("extra");
  let near = 0;
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (nt[i] === nu[j]) {
      const same = rawWord(target[i] ?? "") === rawWord(typed[j] ?? "");
      targetStates[i] = same ? "ok" : "near";
      typedStates[j] = same ? "ok" : "near";
      if (!same) near += 1;
      i += 1;
      j += 1;
    } else if (cell(i + 1, j) >= cell(i, j + 1)) {
      i += 1;
    } else {
      j += 1;
    }
  }
  const matched = cell(0, 0);
  const score = Math.round((matched / Math.max(n, m, 1)) * 100);
  return {
    target,
    typed,
    targetStates,
    typedStates,
    matched,
    near,
    score,
    exact: matched === n && n === m && near === 0,
  };
}

export function wordMatchPercent(target: string, attempt: string): number {
  return diffWords(target, attempt).score;
}

export interface SegmentResult {
  readonly move: string;
  readonly text: string;
  /** Share of the segment's words found in the typed reply, 0 to 1. */
  readonly ratio: number;
}

export const SEGMENT_STATUSES = ["hit", "part", "miss"] as const;
export type SegmentStatus = (typeof SEGMENT_STATUSES)[number];

const HIT_RATIO = 0.8;
const PART_RATIO = 0.4;

export function segmentStatus(ratio: number): SegmentStatus {
  if (ratio >= HIT_RATIO) return "hit";
  return ratio >= PART_RATIO ? "part" : "miss";
}

/** How much of each segment of the suggested reply the member's words reproduced. */
export function segmentResults(
  segments: readonly { readonly move: string; readonly text: string }[],
  diff: WordDiff,
): SegmentResult[] {
  let index = 0;
  return segments.map((segment) => {
    const count = words(segment.text).length;
    let found = 0;
    for (let k = 0; k < count; k += 1) {
      if (diff.targetStates[index + k] !== "miss") found += 1;
    }
    index += count;
    return { move: segment.move, text: segment.text, ratio: count === 0 ? 1 : found / count };
  });
}

export function verdictText(diff: WordDiff): string {
  const n = diff.target.length;
  const miss = n - diff.matched;
  const extra = diff.typed.length - diff.matched;
  if (diff.exact) return "Exact match. Word for word.";
  if (miss === 0 && extra === 0) {
    return `All words are right. Check capital letters and punctuation (${diff.near}).`;
  }
  if (miss === 0) return `All words are there, with ${extra} extra.`;
  const parts = [`${diff.matched} of ${n} words matched`];
  if (extra > 0) parts.push(`${extra} extra`);
  return `${diff.score >= 80 ? "Close. " : "Not yet. "}${parts.join(", ")}.`;
}

export type ScoreTone = "good" | "warn" | "bad";

export function scoreTone(diff: Pick<WordDiff, "exact" | "score">): ScoreTone {
  if (diff.exact || diff.score >= 90) return "good";
  return diff.score >= 60 ? "warn" : "bad";
}

export function toneLabel(diff: Pick<WordDiff, "exact" | "score">): string {
  if (diff.exact) return "Exact";
  if (diff.score >= 90) return "Great";
  return diff.score >= 60 ? "Close" : "Keep going";
}
