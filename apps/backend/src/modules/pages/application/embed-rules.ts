import { NotFoundError, UnprocessableError } from "@anbase/errors";
import {
  PAGE_BODY_FIELD,
  PAGE_ERROR_CODES,
  type PageDoc,
  type PageEmbed,
  pageEmbeds,
} from "@khizana/shared/host";
import type { PageRepository } from "./page-store";

const VALIDATION_FAILED = "Validation failed.";

/** Another workspace's page reads exactly like a page that does not exist. */
export function embedTargetUnknown(pageId: string): UnprocessableError {
  return new UnprocessableError(
    [{ path: PAGE_BODY_FIELD.doc, message: `No page ${pageId} in this workspace to embed.` }],
    VALIDATION_FAILED,
    { pageId },
    PAGE_ERROR_CODES.embedTargetUnknown,
  );
}

export function embedTargetGone(target: string | null): NotFoundError {
  return new NotFoundError(
    "The board or heading this embed shows is no longer on its page.",
    { target },
    PAGE_ERROR_CODES.embedTargetGone,
  );
}

export function embedVersionGone(version: number): NotFoundError {
  return new NotFoundError(
    "The version this embed is pinned to is no longer kept; pin a newer one.",
    { version },
    PAGE_ERROR_CODES.embedVersionGone,
  );
}

function pageIds(embeds: readonly PageEmbed[]): Set<string> {
  return new Set(embeds.map((embed) => embed.attrs.page));
}

export interface EmbedTargetCheck {
  readonly workspaceId: string;
  readonly pageId: string;
  readonly next: PageDoc | null;
  readonly before: PageDoc | null;
}

/**
 * Every page a write newly embeds is a page of the same workspace. Only new targets are looked
 * up, so a body already embedding a page that later went away still saves.
 */
export async function requireEmbedTargets(
  pages: Pick<PageRepository, "findNodes">,
  check: EmbedTargetCheck,
): Promise<void> {
  if (check.next === null) return;
  const known = check.before === null ? new Set<string>() : pageIds(pageEmbeds(check.before));
  known.add(check.pageId);
  const fresh = [...pageIds(pageEmbeds(check.next))].filter((id) => !known.has(id));
  if (fresh.length === 0) return;
  const found = new Set((await pages.findNodes(check.workspaceId, fresh)).map((node) => node.id));
  const missing = fresh.find((id) => !found.has(id));
  if (missing !== undefined) throw embedTargetUnknown(missing);
}
