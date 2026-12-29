import { UNSUPPORTED_BLOCK } from "@khizana/shared/host";
import { mergeAttributes, Node } from "@tiptap/core";
import { ORIGINAL_ATTR } from "../../codec";

const UNSUPPORTED_SELECTOR = `div[data-type="${UNSUPPORTED_BLOCK}"]`;

/**
 * A block this editor cannot edit. It holds the stored block whole and is never edited, so the
 * save gives it back exactly as it was loaded.
 */
export const UnsupportedBlock = Node.create({
  name: UNSUPPORTED_BLOCK,
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { label: "" };
  },

  addAttributes() {
    return { [ORIGINAL_ATTR]: { default: null, rendered: false } };
  },

  parseHTML() {
    return [{ tag: UNSUPPORTED_SELECTOR }];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = mergeAttributes(HTMLAttributes, {
      "data-type": UNSUPPORTED_BLOCK,
      contenteditable: "false",
    });
    return ["div", attrs, this.options.label];
  },
});
