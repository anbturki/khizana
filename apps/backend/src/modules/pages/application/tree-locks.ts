import { ConflictError, NotFoundError } from "@anbase/errors";
import { PAGE_ERROR_CODES } from "@khizana/shared/host";
import type { PageRepository, StoredPage } from "./page-store";

function movedMeanwhile(): ConflictError {
  return new ConflictError(
    "The page moved to another space while this ran; try again.",
    undefined,
    PAGE_ERROR_CODES.invalidMove,
  );
}

async function found(pages: PageRepository, workspaceId: string, id: string): Promise<StoredPage> {
  const page = await pages.findPage(workspaceId, id);
  if (page === null) throw new NotFoundError();
  return page;
}

/**
 * Reads the pages, locks the spaces they sit in (in id order, so two transactions never wait on
 * each other), then reads them again under the lock. A page that changed space in between is a
 * conflict to retry rather than a tree change made under the wrong lock.
 */
export async function lockedPages(
  pages: PageRepository,
  workspaceId: string,
  ids: readonly string[],
): Promise<StoredPage[]> {
  const before = await Promise.all(ids.map((id) => found(pages, workspaceId, id)));
  const spaceIds = [...new Set(before.map((page) => page.spaceId))].sort();
  await pages.lockSpaces(workspaceId, spaceIds);
  const after = await Promise.all(ids.map((id) => found(pages, workspaceId, id)));
  const moved = after.some((page, index) => page.spaceId !== before[index]?.spaceId);
  if (moved) throw movedMeanwhile();
  return after;
}

export async function lockedPage(
  pages: PageRepository,
  workspaceId: string,
  id: string,
): Promise<StoredPage> {
  const [page] = await lockedPages(pages, workspaceId, [id]);
  if (page === undefined) throw new NotFoundError();
  return page;
}
