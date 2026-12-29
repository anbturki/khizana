import { PAGE_EMBED_NODE } from "@khizana/shared/host";
import { PanelsTopLeft } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";
import { EmbedBlock } from "./embed-node";

export const embedBlock: BlockDefinition = {
  type: PAGE_EMBED_NODE,
  extensions: ({ embedView, openPage }) => [
    EmbedBlock.configure({ view: embedView ?? null, openPage: openPage ?? null }),
  ],
  slash: [
    {
      id: "embed",
      action: SLASH_ACTIONS.embed,
      icon: PanelsTopLeft,
      keywords: ["page", "canvas", "board", "section", "include"],
    },
  ],
};
