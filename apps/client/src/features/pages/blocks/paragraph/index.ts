import { Pilcrow } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";

export const paragraphBlock: BlockDefinition = {
  type: "paragraph",
  extensions: () => [],
  slash: [
    {
      id: "paragraph",
      action: SLASH_ACTIONS.insert,
      icon: Pilcrow,
      keywords: ["text", "plain"],
      insert: (chain) => chain.setParagraph(),
    },
  ],
};
