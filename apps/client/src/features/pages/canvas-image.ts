import { CANVAS_LIMITS } from "@khizana/shared/host";
import type { PlacedImage } from "./canvas-insert";

/** Raster types a board can show from a data: URL; SVG stays out, as markup is cleaned apart. */
export const BOARD_IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;

/**
 * Boards load pictures only from data: URLs, which live inside the board's markup, so one picture
 * may take at most half of what a board holds.
 */
export const IMAGE_MAX_CHARS = Math.floor(CANVAS_LIMITS.boardHtmlChars / 2);
/** The largest file whose data: URL (about 4/3 of the file) still fits. */
export const IMAGE_MAX_BYTES = Math.floor((IMAGE_MAX_CHARS * 3) / 4);
const PLACED_MAX_WIDTH = 480;

export const IMAGE_READ_RESULTS = ["read", "wrongType", "tooLarge", "unreadable"] as const;
export type ImageReadResult = (typeof IMAGE_READ_RESULTS)[number];
export const IMAGE_READ = {
  read: "read",
  wrongType: "wrongType",
  tooLarge: "tooLarge",
  unreadable: "unreadable",
} as const satisfies Record<ImageReadResult, ImageReadResult>;

export type ImageRead =
  | { readonly result: typeof IMAGE_READ.read; readonly image: PlacedImage }
  | { readonly result: Exclude<ImageReadResult, typeof IMAGE_READ.read> };

function isBoardImageType(type: string): boolean {
  return BOARD_IMAGE_TYPES.some((each) => each === type);
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject());
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** A picked file as a data: URL with a placing size, or why it cannot go in a board. */
export async function readBoardImage(file: File): Promise<ImageRead> {
  if (!isBoardImageType(file.type)) return { result: IMAGE_READ.wrongType };
  if (file.size > IMAGE_MAX_BYTES) return { result: IMAGE_READ.tooLarge };
  try {
    const src = await readDataUrl(file);
    if (src.length > IMAGE_MAX_CHARS) return { result: IMAGE_READ.tooLarge };
    const element = new Image();
    element.src = src;
    await element.decode();
    const scale = Math.min(1, PLACED_MAX_WIDTH / element.naturalWidth);
    const w = Math.max(1, Math.round(element.naturalWidth * scale));
    const h = Math.max(1, Math.round(element.naturalHeight * scale));
    return { result: IMAGE_READ.read, image: { src, w, h } };
  } catch {
    return { result: IMAGE_READ.unreadable };
  }
}
