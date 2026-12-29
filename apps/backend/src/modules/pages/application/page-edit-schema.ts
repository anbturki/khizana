import { BLOCK_ID_PATTERN, PAGE_LIMITS, PAGE_READ_LIMITS } from "@khizana/shared/host";
import { z } from "zod";
import { PAGE_EDIT_KINDS } from "./page-markdown-use-cases";

const markdown = z.string().max(PAGE_LIMITS.markdownChars);
const blockId = z.string().regex(BLOCK_ID_PATTERN);
const section = z.string().min(1).max(PAGE_READ_LIMITS.sectionRefChars);

/** One edit an agent or client sends; the same shape over HTTP and MCP. */
export const pageEditSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal(PAGE_EDIT_KINDS.append), markdown }).strict(),
  z.object({ kind: z.literal(PAGE_EDIT_KINDS.insertAfter), blockId, markdown }).strict(),
  z.object({ kind: z.literal(PAGE_EDIT_KINDS.replaceBlock), blockId, markdown }).strict(),
  z.object({ kind: z.literal(PAGE_EDIT_KINDS.replaceAll), markdown }).strict(),
  z.object({ kind: z.literal(PAGE_EDIT_KINDS.replaceSection), section, markdown }).strict(),
  z
    .object({
      kind: z.literal(PAGE_EDIT_KINDS.rename),
      title: z.string().max(PAGE_LIMITS.titleChars),
    })
    .strict(),
]);

export const pageEditsSchema = z.array(pageEditSchema).min(1).max(PAGE_LIMITS.editsPerCall);
export const noteTextSchema = z.string().trim().min(1).max(PAGE_LIMITS.noteChars);
