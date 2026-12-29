import { DATE_ATTR, DATE_NODE } from "@khizana/shared/host";
import { mergeAttributes, Node } from "@tiptap/core";

const DATE_SELECTOR = `time[data-type="${DATE_NODE}"]`;

interface DateOptions {
  readonly format: (isoDay: string) => string;
}

function dayOf(attrs: Record<string, unknown>): string {
  const day = attrs[DATE_ATTR];
  return typeof day === "string" ? day : "";
}

/** An inline calendar day, stored as YYYY-MM-DD and shown the way the reader reads dates. */
export const DateNode = Node.create<DateOptions>({
  name: DATE_NODE,
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,

  addOptions() {
    return { format: (isoDay) => isoDay };
  },

  addAttributes() {
    return {
      [DATE_ATTR]: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("datetime"),
        renderHTML: (attrs: Record<string, unknown>) => ({ datetime: attrs[DATE_ATTR] }),
      },
    };
  },

  parseHTML() {
    return [{ tag: DATE_SELECTOR }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = mergeAttributes(HTMLAttributes, { "data-type": DATE_NODE });
    return ["time", attrs, this.options.format(dayOf(node.attrs))];
  },

  renderText({ node }) {
    return dayOf(node.attrs);
  },
});
