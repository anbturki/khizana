import { PAGE_LIMITS } from "@khizana/shared/host";
import type { PageAuthor } from "./page-rules";
import type { PageRepository, StoredPage } from "./page-store";

/**
 * Records the body just saved as a version. A save by the same member through the same agent
 * within the debounce window replaces their newest version, so a burst of typing keeps one version; the
 * page then keeps only its newest versions.
 */
export async function snapshot(
  pages: PageRepository,
  page: StoredPage,
  author: PageAuthor,
  now: Date,
): Promise<void> {
  const [latest] = await pages.listVersions(page.workspaceId, page.id);
  const sinceLatest =
    latest === undefined ? Number.POSITIVE_INFINITY : now.getTime() - latest.createdAt.getTime();
  const sameWriter =
    latest?.actorId === author.memberId && latest.agent?.kind === author.agent?.kind;
  const sameBurst = sameWriter && sinceLatest < PAGE_LIMITS.versionDebounceMs;
  if (sameBurst && latest !== undefined) {
    await pages.deleteVersion(page.workspaceId, page.id, latest.version);
  }
  await pages.insertVersion({
    workspaceId: page.workspaceId,
    pageId: page.id,
    version: page.docVersion,
    doc: page.doc,
    actorId: author.memberId,
    agent: author.agent,
    createdAt: now,
  });
  await pages.thinVersions(page.workspaceId, page.id, PAGE_LIMITS.versionsPerPage);
}
