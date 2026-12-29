import { FILE_ID_ATTR } from "@khizana/shared/host";
import { mergeAttributes, Node } from "@tiptap/core";
import type { FileUrl } from "../block-definition";

export const FILE_NODE = "file";
const FILE_SELECTOR = `div[data-type="${FILE_NODE}"]`;

interface FileBlockOptions {
  readonly fileUrl: FileUrl;
}

/**
 * A file from the host file service, shown by name. Its link is always built from the stored
 * file id, never from a link kept in the body.
 */
export const FileBlock = Node.create<FileBlockOptions>({
  name: FILE_NODE,
  group: "block",
  atom: true,

  addOptions() {
    return { fileUrl: () => "" };
  },

  addAttributes() {
    return {
      [FILE_ID_ATTR]: { default: null, rendered: false },
      name: { default: "", rendered: false },
      href: { default: null, rendered: false },
    };
  },

  parseHTML() {
    return [{ tag: FILE_SELECTOR }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = mergeAttributes(HTMLAttributes, { "data-type": FILE_NODE });
    const name = String(node.attrs.name);
    const fileId = node.attrs[FILE_ID_ATTR];
    if (typeof fileId !== "string") return ["div", attrs, name];
    const href = this.options.fileUrl(fileId);
    return ["div", attrs, ["a", { href, rel: "noopener", target: "_blank" }, name]];
  },
});
