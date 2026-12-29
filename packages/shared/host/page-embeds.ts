import { z } from "zod";
import { BLOCK_ID_PATTERN, PAGE_LIMITS, type PageDoc, pageDocSchema } from "./pages";

/** A top-level doc block that shows a board of a canvas, or a section of a doc. */
export const PAGE_EMBED_NODE = "embed";

/** Which version of the embedded page a reader sees: the one picked, or always the newest. */
export const EMBED_VERSION_MODES = ["pinned", "latest"] as const;
export type EmbedVersionMode = (typeof EMBED_VERSION_MODES)[number];
export const EMBED_VERSION_MODE = {
  pinned: "pinned",
  latest: "latest",
} as const satisfies Record<EmbedVersionMode, EmbedVersionMode>;

/** Whether an embed's page can be shown: a page in the trash, or gone, is unavailable. */
export const PAGE_EMBED_STATES = ["ready", "unavailable"] as const;
export type PageEmbedState = (typeof PAGE_EMBED_STATES)[number];
export const PAGE_EMBED_STATE = {
  ready: "ready",
  unavailable: "unavailable",
} as const satisfies Record<PageEmbedState, PageEmbedState>;

function hasValue<T>(value: T | null | undefined): value is T {
  return value !== undefined && value !== null;
}

const embedAttrsSchema = z
  .object({
    id: z.string().regex(BLOCK_ID_PATTERN),
    page: z.uuid(),
    /** A board id of a canvas, or the block id of a heading of a doc. */
    target: z.string().regex(BLOCK_ID_PATTERN).nullish(),
    mode: z.enum(EMBED_VERSION_MODES),
    version: z.number().int().min(1).nullish(),
  })
  .strict()
  .superRefine((attrs, ctx) => {
    const pinned = attrs.mode === EMBED_VERSION_MODE.pinned;
    if (pinned && !hasValue(attrs.version)) {
      ctx.addIssue({
        code: "custom",
        path: ["version"],
        message: "A pinned embed names the version it shows.",
      });
    }
    if (!pinned && hasValue(attrs.version)) {
      ctx.addIssue({
        code: "custom",
        path: ["version"],
        message: "A latest embed always shows the newest version; send no version.",
      });
    }
  });

export const pageEmbedSchema = z
  .object({ type: z.literal(PAGE_EMBED_NODE), attrs: embedAttrsSchema })
  .strict();
export type PageEmbed = z.infer<typeof pageEmbedSchema>;
export type PageEmbedAttrs = PageEmbed["attrs"];

/** The embeds of a doc, read loosely so a stored body holding a malformed one still opens. */
export function pageEmbeds(doc: PageDoc): PageEmbed[] {
  return doc.content.flatMap((block) => {
    if (block.type !== PAGE_EMBED_NODE) return [];
    const parsed = pageEmbedSchema.safeParse(block);
    return parsed.success ? [parsed.data] : [];
  });
}

/** A doc body whose embeds are each well formed, and at most a bounded few. */
export const pageDocWithEmbedsSchema = pageDocSchema.superRefine((doc, ctx) => {
  const embeds = doc.content.flatMap((block, index) =>
    block.type === PAGE_EMBED_NODE ? [{ block, index }] : [],
  );
  if (embeds.length > PAGE_LIMITS.embedsPerPage) {
    ctx.addIssue({
      code: "custom",
      path: ["content"],
      message: `A page holds at most ${PAGE_LIMITS.embedsPerPage} embeds.`,
    });
  }
  for (const { block, index } of embeds) {
    const parsed = pageEmbedSchema.safeParse(block);
    if (parsed.success) continue;
    for (const issue of parsed.error.issues) {
      ctx.addIssue({
        code: "custom",
        path: ["content", index, ...issue.path],
        message: issue.message,
      });
    }
  }
});
