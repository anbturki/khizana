import { TABLE_OF_CONTENTS_NODE } from "@khizana/shared/host";
import { ListTree } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";
import { TableOfContents } from "./toc-node";

export const tableOfContentsBlock: BlockDefinition = {
  type: TABLE_OF_CONTENTS_NODE,
  extensions: ({ nodeViews }) => [
    TableOfContents.configure({ view: nodeViews?.tableOfContents ?? null }),
  ],
  slash: [
    {
      id: "tableOfContents",
      action: SLASH_ACTIONS.insert,
      icon: ListTree,
      keywords: ["toc", "contents", "outline", "headings"],
      insert: (chain) =>
        chain.insertContent({ type: TABLE_OF_CONTENTS_NODE }).createParagraphNear(),
    },
  ],
};
