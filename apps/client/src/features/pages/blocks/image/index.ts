import {
  FILE_ID_ATTR,
  IMAGE_CAPTION_ATTR,
  IMAGE_SIZE_ATTR,
  IMAGE_SIZES,
  type ImageSize,
} from "@khizana/shared/host";
import { mergeAttributes } from "@tiptap/core";
import { Image, type ImageOptions } from "@tiptap/extension-image";
import { ImagePlus } from "lucide-react";
import { type BlockDefinition, type FileUrl, SLASH_ACTIONS } from "../block-definition";

export const IMAGE_NODE = "image";
const FIGURE_SIZE_DATA = "data-size";
const FIGURE_CAPTION_DATA = "data-caption";

function figureOf(element: HTMLElement): HTMLElement | null {
  return element.closest("figure");
}

function sizeOf(element: HTMLElement): ImageSize | null {
  const stored = figureOf(element)?.getAttribute(FIGURE_SIZE_DATA);
  return IMAGE_SIZES.find((size) => size === stored) ?? null;
}

function captionOf(element: HTMLElement): string | null {
  return figureOf(element)?.getAttribute(FIGURE_CAPTION_DATA) ?? null;
}

function textAttr(value: unknown): string {
  return typeof value === "string" ? value : "";
}

// The image is always drawn from its stored file id, never from a link kept in the body, so a
// body written by another client cannot point it anywhere else.
const PageImage = Image.extend<ImageOptions & { fileUrl: FileUrl }>({
  addOptions() {
    const inherited: ImageOptions = this.parent?.() ?? {
      inline: false,
      allowBase64: false,
      HTMLAttributes: {},
      resize: false,
    };
    return { ...inherited, fileUrl: () => "" };
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      src: { default: null, rendered: false },
      [FILE_ID_ATTR]: { default: null, rendered: false },
      [IMAGE_SIZE_ATTR]: { default: null, rendered: false, parseHTML: sizeOf },
      [IMAGE_CAPTION_ATTR]: { default: null, rendered: false, parseHTML: captionOf },
    };
  },
  // Drawn as a figure so the caption sits under the image and the size sets its width.
  renderHTML({ node, HTMLAttributes }) {
    const fileId = node.attrs[FILE_ID_ATTR];
    const src = typeof fileId === "string" ? this.options.fileUrl(fileId) : "";
    const caption = textAttr(node.attrs[IMAGE_CAPTION_ATTR]);
    const figure = {
      [FIGURE_SIZE_DATA]: textAttr(node.attrs[IMAGE_SIZE_ATTR]),
      [FIGURE_CAPTION_DATA]: caption,
    };
    const image = ["img", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, { src })];
    if (caption === "") return ["figure", figure, image];
    return ["figure", figure, image, ["figcaption", {}, caption]];
  },
});

export const imageBlock: BlockDefinition = {
  type: IMAGE_NODE,
  extensions: ({ fileUrl }) => [PageImage.configure({ fileUrl })],
  slash: [
    {
      id: "image",
      action: SLASH_ACTIONS.upload,
      icon: ImagePlus,
      keywords: ["picture", "photo", "upload"],
      accept: "image/*",
      node: (file) => ({
        type: IMAGE_NODE,
        attrs: { src: file.href, alt: file.name, [FILE_ID_ATTR]: file.id },
      }),
    },
  ],
};
