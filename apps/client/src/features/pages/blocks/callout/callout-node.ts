import {
  CALLOUT_TONE_ATTR,
  CALLOUT_TONES,
  type CalloutTone,
  DEFAULT_CALLOUT_TONE,
} from "@khizana/shared/host";
import { mergeAttributes, Node } from "@tiptap/core";

export const CALLOUT_NODE = "callout";
const CALLOUT_SELECTOR = `div[data-type="${CALLOUT_NODE}"]`;
const TONE_DATA = "data-tone";

function toneOf(element: HTMLElement): CalloutTone {
  const stored = element.getAttribute(TONE_DATA);
  return CALLOUT_TONES.find((tone) => tone === stored) ?? DEFAULT_CALLOUT_TONE;
}

/** A highlighted paragraph that sets a note apart from the text around it, in one of four tones. */
export const Callout = Node.create({
  name: CALLOUT_NODE,
  group: "block",
  content: "inline*",
  defining: true,

  addAttributes() {
    return {
      [CALLOUT_TONE_ATTR]: {
        default: DEFAULT_CALLOUT_TONE,
        parseHTML: toneOf,
        renderHTML: (attrs: Record<string, unknown>) => ({ [TONE_DATA]: attrs[CALLOUT_TONE_ATTR] }),
      },
    };
  },

  parseHTML() {
    return [{ tag: CALLOUT_SELECTOR }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": CALLOUT_NODE }), 0];
  },
});
