import { NotFoundError } from "@anbase/errors";
import { PLATFORM_APP } from "@khizana/shared/host";
import { PAGE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { changed, runAudited } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import {
  auditDepsOf,
  loadPageView,
  type PageUseCaseDeps,
  type PageView,
  readAccess,
  type WorkspaceCall,
  writeAccess,
} from "./page-deps";
import { snapshot } from "./page-history";
import {
  authorOf,
  isLive,
  pageArchived,
  pageTarget,
  requireId,
  updatedStamp,
  versionConflict,
} from "./page-rules";
import type { VersionInfo } from "./page-store";

/** A page's saved versions, and putting an earlier body back as a new save. */
export function createPageHistoryUseCases(deps: PageUseCaseDeps) {
  const { pages } = deps;
  const auditDeps = auditDepsOf(deps);

  async function listVersions(ctx: CallContext, id: string): Promise<readonly VersionInfo[]> {
    await readAccess(deps, ctx);
    const page = await pages.findPage(ctx.workspaceId, requireId(id));
    if (page === null) throw new NotFoundError();
    return pages.listVersions(ctx.workspaceId, page.id);
  }

  /** The earlier body becomes the newest one, so restoring can itself be undone. */
  async function restoreVersion(ctx: CallContext, id: string, version: number): Promise<PageView> {
    await writeAccess(deps, ctx);
    const pageId = requireId(id);
    const call: WorkspaceCall = ctx;
    const restored = await runAudited(auditDeps, call, {
      action: PAGE_AUDIT_ACTIONS.versionRestored,
      app: PLATFORM_APP,
      target: pageTarget(pageId),
      async run(tx) {
        const page = await tx.pages.findPage(ctx.workspaceId, pageId);
        if (page === null) throw new NotFoundError();
        if (!isLive(page)) throw pageArchived();
        const earlier = await tx.pages.findVersion(ctx.workspaceId, pageId, version);
        if (earlier === null) throw new NotFoundError();
        const author = authorOf(ctx.actor);
        const updated = await tx.pages.updatePage(ctx.workspaceId, pageId, {
          doc: { body: earlier.doc, expectedDocVersion: page.docVersion },
          ...updatedStamp(author),
          updatedAt: deps.now(),
        });
        if (updated === null) throw versionConflict(page.docVersion);
        await snapshot(tx.pages, updated, author, deps.now());
        return changed(await loadPageView(tx.pages, updated), {
          summary: { fromVersion: version, docVersion: updated.docVersion },
        });
      },
    });
    await deps.derived.saved(ctx, restored);
    return restored;
  }

  return { listVersions, restoreVersion };
}
