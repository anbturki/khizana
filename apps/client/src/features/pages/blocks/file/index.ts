import { FILE_ID_ATTR, PAGE_FILE_ACCEPT } from "@khizana/shared/host";
import { Paperclip } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";
import { FILE_NODE, FileBlock } from "./file-node";

export const fileBlock: BlockDefinition = {
  type: FILE_NODE,
  extensions: ({ fileUrl }) => [FileBlock.configure({ fileUrl })],
  slash: [
    {
      id: "file",
      action: SLASH_ACTIONS.upload,
      icon: Paperclip,
      keywords: ["attachment", "upload", "pdf", "document"],
      accept: PAGE_FILE_ACCEPT.join(","),
      node: (file) => ({
        type: FILE_NODE,
        attrs: { [FILE_ID_ATTR]: file.id, name: file.name, href: file.href },
      }),
    },
  ],
};
