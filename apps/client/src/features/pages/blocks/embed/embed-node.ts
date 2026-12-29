import { EMBED_VERSION_MODE, PAGE_EMBED_NODE } from "@khizana/shared/host";
import { mergeAttributes, Node } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { type ReactNodeViewProps, ReactNodeViewRenderer } from "@tiptap/react";
import type { ComponentType } from "react";

const EMBED_SELECTOR = `div[data-type="${PAGE_EMBED_NODE}"]`;

interface EmbedOptions {
  readonly view: ComponentType<ReactNodeViewProps> | null;
  readonly openPage: ((pageId: string) => void) | null;
}

function textAttr(name: string) {
  return {
    default: null,
    parseHTML: (element: HTMLElement) => element.getAttribute(`data-${name}`),
    renderHTML: (attrs: Record<string, unknown>) => {
      const value = attrs[name];
      return value === null || value === undefined ? {} : { [`data-${name}`]: String(value) };
    },
  };
}

function parseVersion(element: HTMLElement): number | null {
  const version = Number.parseInt(element.getAttribute("data-version") ?? "", 10);
  return Number.isInteger(version) ? version : null;
}

// Attributes travel as data attributes, so a copied embed pastes back whole.
export const EmbedBlock = Node.create<EmbedOptions>({
  name: PAGE_EMBED_NODE,
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return { view: null, openPage: null };
  },

  addAttributes() {
    return {
      page: textAttr("page"),
      target: textAttr("target"),
      mode: { ...textAttr("mode"), default: EMBED_VERSION_MODE.latest },
      version: { ...textAttr("version"), parseHTML: parseVersion },
    };
  },

  parseHTML() {
    return [{ tag: EMBED_SELECTOR }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": PAGE_EMBED_NODE })];
  },

  addNodeView() {
    const { view } = this.options;
    return view === null ? null : ReactNodeViewRenderer(view);
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { openPage } = this.options;
        const { selection } = editor.state;
        const selected = selection instanceof NodeSelection ? selection.node : null;
        const page: unknown = selected?.attrs.page;
        const isEmbed = selected?.type.name === PAGE_EMBED_NODE;
        if (openPage === null || !isEmbed || typeof page !== "string") return false;
        openPage(page);
        return true;
      },
    };
  },
});
