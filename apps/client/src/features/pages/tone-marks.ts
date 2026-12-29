import { TEXT_TONES, type TextTone, TONE_ATTR, TONE_MARKS } from "@khizana/shared/host";
import { Mark, mergeAttributes } from "@tiptap/core";

const TONE_DATA = "data-tone";
const HIGHLIGHT_SHORTCUT = "Mod-Shift-h";
export const DEFAULT_HIGHLIGHT_TONE: TextTone = "amber";

function toneOf(element: HTMLElement): TextTone | null {
  const stored = element.getAttribute(TONE_DATA);
  return TEXT_TONES.find((tone) => tone === stored) ?? null;
}

// A tone is a theme name, never a colour value, so a pasted inline style cannot bring one in.
function toneMark(name: string, tag: string) {
  return Mark.create({
    name,

    addAttributes() {
      return {
        [TONE_ATTR]: {
          default: null,
          parseHTML: toneOf,
          renderHTML: (attrs: Record<string, unknown>) => ({ [TONE_DATA]: attrs[TONE_ATTR] }),
        },
      };
    },

    parseHTML() {
      return [{ tag: `${tag}[data-mark="${name}"]` }];
    },

    renderHTML({ HTMLAttributes }) {
      return [tag, mergeAttributes(HTMLAttributes, { "data-mark": name }), 0];
    },
  });
}

export const TextColor = toneMark(TONE_MARKS.textColor, "span");

export const Highlight = toneMark(TONE_MARKS.highlight, "mark").extend({
  addKeyboardShortcuts() {
    return {
      [HIGHLIGHT_SHORTCUT]: () =>
        this.editor.commands.toggleMark(TONE_MARKS.highlight, {
          [TONE_ATTR]: DEFAULT_HIGHLIGHT_TONE,
        }),
    };
  },
});
