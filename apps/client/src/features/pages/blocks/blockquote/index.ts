import { TextQuote } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";

export const blockquoteBlock: BlockDefinition = {
  type: "blockquote",
  extensions: () => [],
  slash: [
    {
      id: "blockquote",
      action: SLASH_ACTIONS.insert,
      icon: TextQuote,
      keywords: ["quote", "citation"],
      insert: (chain) => chain.toggleBlockquote(),
    },
  ],
};
