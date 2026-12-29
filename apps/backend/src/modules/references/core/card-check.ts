import type { EmbedBlock, ReferenceCard } from "@khizana/host-sdk";
import { CARD_TONES, EMBED_BLOCK_TYPES, type HostLimits } from "@khizana/shared/host";
import { z } from "zod";

// Resolver output is untrusted: plain text only, and links stay on the host's own origin.
const CONTROL_CHARACTERS = /\p{Cc}/u;
const LAYOUT_CHARACTERS = new Set(["\n", "\t"]);
const PATH_ROOT = "/";
const PROTOCOL_RELATIVE = "//";
const BACKSLASH = "\\";

function hasControlBesidesLayout(value: string): boolean {
  return [...value].some((char) => CONTROL_CHARACTERS.test(char) && !LAYOUT_CHARACTERS.has(char));
}

function line(max: number) {
  return z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !CONTROL_CHARACTERS.test(value));
}

function isHostRelative(value: unknown, max: number): value is `/${string}` {
  if (typeof value !== "string" || value.length > max) return false;
  const onOrigin = value.startsWith(PATH_ROOT) && !value.startsWith(PROTOCOL_RELATIVE);
  return onOrigin && !value.includes(BACKSLASH) && !CONTROL_CHARACTERS.test(value);
}

function cardSchema(limits: HostLimits, iconKeys: ReadonlySet<string>) {
  return z.object({
    title: line(limits.cardTitleChars),
    subtitle: line(limits.cardSubtitleChars).optional(),
    iconKey: z
      .string()
      .refine((key) => iconKeys.has(key))
      .optional(),
    status: z.object({ label: line(limits.cardTitleChars), tone: z.enum(CARD_TONES) }).optional(),
    href: z.custom<`/${string}`>((value) => isHostRelative(value, limits.cardHrefChars)),
    updatedAt: z.iso.datetime({ offset: true }).optional(),
  });
}

function blocksSchema(limits: HostLimits) {
  const text = z
    .string()
    .max(limits.embedBlockChars)
    .refine((value) => !hasControlBesidesLayout(value));
  const block = z.object({
    type: z.enum(EMBED_BLOCK_TYPES),
    text: text.optional(),
    items: z.array(text).max(limits.embedMaxBlocks).optional(),
  });
  return z.array(block).max(limits.embedMaxBlocks);
}

export interface CardCheck {
  /** The card as the host will show it, or null when it breaks a rule. */
  card(app: string, card: unknown): ReferenceCard | null;
  blocks(blocks: unknown): readonly EmbedBlock[] | null;
}

export function createCardCheck(
  limits: HostLimits,
  iconKeysOf: (app: string) => ReadonlySet<string>,
): CardCheck {
  const cardSchemas = new Map<string, ReturnType<typeof cardSchema>>();
  const blocks = blocksSchema(limits);

  function schemaFor(app: string) {
    const cached = cardSchemas.get(app);
    if (cached !== undefined) return cached;
    const schema = cardSchema(limits, iconKeysOf(app));
    cardSchemas.set(app, schema);
    return schema;
  }

  return {
    card(app, card) {
      const parsed = schemaFor(app).safeParse(card);
      return parsed.success ? parsed.data : null;
    },
    blocks(value) {
      const parsed = blocks.safeParse(value);
      return parsed.success ? parsed.data : null;
    },
  };
}
