import { MENTION_LABEL_ATTR, MENTION_NODE, MENTION_REF_ATTR } from "@khizana/shared/host";
import { mergeAttributes, Node } from "@tiptap/core";

const MENTION_SELECTOR = `span[data-type="${MENTION_NODE}"]`;
const MENTION_SIGIL = "@";

/**
 * An inline reference to a page or any other resource, stored as its `khizana:` reference.
 * The label is what the mention read when it was made; the link graph keeps the live title.
 */
export const Mention = Node.create({
  name: MENTION_NODE,
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,

  addAttributes() {
    return {
      [MENTION_REF_ATTR]: { default: null, rendered: false },
      [MENTION_LABEL_ATTR]: { default: "", rendered: false },
    };
  },

  parseHTML() {
    return [{ tag: MENTION_SELECTOR }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = mergeAttributes(HTMLAttributes, { "data-type": MENTION_NODE });
    return ["span", attrs, `${MENTION_SIGIL}${String(node.attrs[MENTION_LABEL_ATTR])}`];
  },

  renderText({ node }) {
    return `${MENTION_SIGIL}${String(node.attrs[MENTION_LABEL_ATTR])}`;
  },
});
