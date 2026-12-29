import { List } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";

export const bulletListBlock: BlockDefinition = {
  type: "bulletList",
  extensions: () => [],
  slash: [
    {
      id: "bulletList",
      action: SLASH_ACTIONS.insert,
      icon: List,
      keywords: ["bullet", "unordered", "list"],
      insert: (chain) => chain.toggleBulletList(),
    },
  ],
};
