import { invalid } from "./page-rules";

const HIGH_SURROGATE = { min: 0xd800, max: 0xdbff } as const;

/** A bounded part of a longer text; `nextOffset` resumes exactly where `text` stops. */
export interface TextSlice {
  readonly text: string;
  readonly offset: number;
  readonly totalChars: number;
  readonly truncated: boolean;
  readonly nextOffset: number | null;
}

function splitsPair(whole: string, end: number): boolean {
  const code = whole.charCodeAt(end - 1);
  return code >= HIGH_SURROGATE.min && code <= HIGH_SURROGATE.max;
}

export function checkedOffset(offset: number, totalChars: number): number {
  if (offset > totalChars) throw invalid("offset", `This text has ${totalChars} characters.`);
  return offset;
}

export function sliceText(whole: string, offset: number, maxChars: number): TextSlice {
  const from = checkedOffset(offset, whole.length);
  let end = Math.min(from + maxChars, whole.length);
  const cutsPair = end < whole.length && end - 1 > from && splitsPair(whole, end);
  if (cutsPair) end -= 1;
  const truncated = end < whole.length;
  return {
    text: whole.slice(from, end),
    offset: from,
    totalChars: whole.length,
    truncated,
    nextOffset: truncated ? end : null,
  };
}
