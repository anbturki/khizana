import {
  FILE_ID_PATTERN,
  PAGE_BATCH_LIMITS,
  PAGE_CONFLICT_MODES,
  PAGE_LIMITS,
} from "@khizana/shared/host";
import { z } from "zod";

const conflictModeSchema = z
  .enum(PAGE_CONFLICT_MODES)
  .describe(
    "What to do when a page already sits at an item's path: skip it (the default), update " +
      "its body as a new version, or fail the whole call before anything is written.",
  );

const pageBatchItemSchema = z
  .object({
    path: z
      .string()
      .min(1)
      .max(PAGE_BATCH_LIMITS.pathChars)
      .describe("Such as guides/setup.md; each folder becomes a page, made when missing."),
    markdown: z.string().max(PAGE_LIMITS.markdownChars),
    title: z
      .string()
      .max(PAGE_LIMITS.titleChars)
      .optional()
      .describe("Absent: the first # heading, else the file name."),
  })
  .strict();

export const pageBatchSchema = z
  .object({
    parentId: z.uuid().describe("The page the paths start under, such as a space's root page."),
    items: z.array(pageBatchItemSchema).min(1).max(PAGE_BATCH_LIMITS.itemsPerCall),
    onConflict: conflictModeSchema.optional(),
  })
  .strict();

export const pageFileImportSchema = z
  .object({
    fileId: z.string().regex(FILE_ID_PATTERN).describe("The id platform_upload_file returned."),
    parentId: z.uuid().describe("The page the imported pages go under."),
    onConflict: conflictModeSchema.optional(),
  })
  .strict();
