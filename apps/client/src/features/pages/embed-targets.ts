import {
  EMBED_VERSION_MODE,
  PAGE_EMBED_NODE,
  PAGE_KIND,
  type PageDoc,
  type PageEmbedAttrs,
} from "@khizana/shared/host";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { z } from "zod";
import type { PageDetail } from "./api";

/** A part of a page an embed can show: a board of a canvas or a heading of a doc. */
export interface EmbedTarget {
  readonly id: string;
  readonly label: string;
}

const textRunSchema = z.object({ text: z.string().optional() });
const headingSchema = z.object({
  type: z.literal("heading"),
  attrs: z.object({ id: z.string() }),
  content: z.array(textRunSchema).optional(),
});

function headingTargets(doc: PageDoc): EmbedTarget[] {
  return doc.content.flatMap((block) => {
    const heading = headingSchema.safeParse(block);
    if (!heading.success) return [];
    const label = (heading.data.content ?? [])
      .map((run) => run.text ?? "")
      .join("")
      .trim();
    return label === "" ? [] : [{ id: heading.data.attrs.id, label }];
  });
}

/** The boards of a canvas, or the top-level headings of a doc, in page order. */
export function embedTargets(page: PageDetail, untitledBoard: string): EmbedTarget[] {
  if (page.kind === PAGE_KIND.doc) return headingTargets(page.doc);
  return page.content.boards.map((board) => ({
    id: board.id,
    label: board.title === "" ? untitledBoard : board.title,
  }));
}

/**
 * A new embed's attributes. A board is pinned to the version picked, so a later redesign does
 * not change the doc under its reader; a doc section always shows the newest text.
 */
export function newEmbedAttrs(page: PageDetail, target: string | null): Omit<PageEmbedAttrs, "id"> {
  if (page.kind === PAGE_KIND.canvas) {
    return { page: page.id, target, mode: EMBED_VERSION_MODE.pinned, version: page.docVersion };
  }
  return { page: page.id, target, mode: EMBED_VERSION_MODE.latest, version: null };
}

/** How many embeds the body holds now. */
export function embedCount(doc: ProseNode): number {
  let count = 0;
  doc.forEach((block) => {
    if (block.type.name === PAGE_EMBED_NODE) count += 1;
  });
  return count;
}
