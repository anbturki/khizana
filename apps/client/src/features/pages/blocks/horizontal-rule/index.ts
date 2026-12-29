import { Minus } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";

export const horizontalRuleBlock: BlockDefinition = {
  type: "horizontalRule",
  extensions: () => [],
  slash: [
    {
      id: "horizontalRule",
      action: SLASH_ACTIONS.insert,
      icon: Minus,
      keywords: ["divider", "separator", "line", "hr"],
      insert: (chain) => chain.setHorizontalRule(),
    },
  ],
};
