import { TABLE_OF_CONTENTS_NODE } from "@khizana/shared/host";
import { mergeAttributes, Node } from "@tiptap/core";
import { type ReactNodeViewProps, ReactNodeViewRenderer } from "@tiptap/react";
import type { ComponentType } from "react";

const TOC_SELECTOR = `nav[data-type="${TABLE_OF_CONTENTS_NODE}"]`;

interface TableOfContentsOptions {
  readonly view: ComponentType<ReactNodeViewProps> | null;
}

/** The page's headings as a list, built from the body each time it is drawn. */
export const TableOfContents = Node.create<TableOfContentsOptions>({
  name: TABLE_OF_CONTENTS_NODE,
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return { view: null };
  },

  parseHTML() {
    return [{ tag: TOC_SELECTOR }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["nav", mergeAttributes(HTMLAttributes, { "data-type": TABLE_OF_CONTENTS_NODE })];
  },

  addNodeView() {
    const { view } = this.options;
    return view === null ? null : ReactNodeViewRenderer(view);
  },
});
