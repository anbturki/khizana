import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import { type ReactNodeViewProps, ReactNodeViewRenderer } from "@tiptap/react";
import { common, createLowlight } from "lowlight";
import { SquareCode } from "lucide-react";
import type { ComponentType } from "react";
import { type BlockDefinition, SLASH_ACTIONS, VIEWED_BLOCKS } from "../block-definition";

const lowlight = createLowlight(common);

// The language stays in the code block's own `language` attribute, which markdown keeps as the
// fence's info string.
function pageCodeBlock(view: ComponentType<ReactNodeViewProps> | null) {
  return CodeBlockLowlight.extend({
    addNodeView() {
      return view === null ? null : ReactNodeViewRenderer(view);
    },
  }).configure({ lowlight });
}

export const codeBlockBlock: BlockDefinition = {
  type: VIEWED_BLOCKS.codeBlock,
  extensions: ({ nodeViews }) => [pageCodeBlock(nodeViews?.codeBlock ?? null)],
  slash: [
    {
      id: "codeBlock",
      action: SLASH_ACTIONS.insert,
      icon: SquareCode,
      keywords: ["code", "snippet", "pre"],
      insert: (chain) => chain.toggleCodeBlock(),
    },
  ],
};
