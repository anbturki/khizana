import { ListOrdered } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";

export const orderedListBlock: BlockDefinition = {
  type: "orderedList",
  extensions: () => [],
  slash: [
    {
      id: "orderedList",
      action: SLASH_ACTIONS.insert,
      icon: ListOrdered,
      keywords: ["numbered", "ordered", "list"],
      insert: (chain) => chain.toggleOrderedList(),
    },
  ],
};
