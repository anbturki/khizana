import {
  CALLOUT_TONE_ATTR,
  CALLOUT_TONES,
  type CalloutTone,
  DEFAULT_CALLOUT_TONE,
} from "@khizana/shared/host";
import type { Paragraph } from "mdast";
import type { EditorNode } from "./editor-json";

// GitHub alert syntax. IMPORTANT has no callout tone, so it keeps reading as a plain quote.
const CALLOUT_MARKERS = {
  info: "[!NOTE]",
  success: "[!TIP]",
  warning: "[!WARNING]",
  danger: "[!CAUTION]",
} as const satisfies Record<CalloutTone, string>;

/** The line a table of contents is spelled as, the marker many markdown tools expand. */
export const TOC_MARKER = "[TOC]";

export function calloutMarker(node: EditorNode): string {
  const stored = node.attrs?.[CALLOUT_TONE_ATTR];
  const tone = CALLOUT_TONES.find((candidate) => candidate === stored) ?? DEFAULT_CALLOUT_TONE;
  return CALLOUT_MARKERS[tone];
}

export interface CalloutOpener {
  readonly tone: CalloutTone;
  readonly marker: string;
}

/** The callout tone a quote's first text opens with, or null for a plain quote. */
export function calloutOpener(text: string): CalloutOpener | null {
  const tone = CALLOUT_TONES.find((candidate) => text.startsWith(CALLOUT_MARKERS[candidate]));
  return tone === undefined ? null : { tone, marker: CALLOUT_MARKERS[tone] };
}

export function isTocParagraph(node: Paragraph): boolean {
  const [only, ...rest] = node.children;
  return only?.type === "text" && rest.length === 0 && only.value.trim() === TOC_MARKER;
}
