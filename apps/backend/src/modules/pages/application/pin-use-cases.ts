import { NotFoundError } from "@anbase/errors";
import { PLATFORM_APP } from "@khizana/shared/host";
import { SPACE_AUDIT_ACTIONS, type SpaceAuditAction } from "../../audit/core/audit-actions";
import { changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import {
  auditDepsOf,
  type PageUseCaseDeps,
  readAccess,
  type SpaceView,
  toSpaceView,
  type WorkspaceCall,
} from "./page-deps";
import { invalid, requireId, sameOrder, spaceTarget } from "./page-rules";
import type { PageRepository } from "./page-store";

const PINS_TARGET_KIND = "space_pins";

function isOrderOf(current: readonly string[], order: readonly string[]): boolean {
  const pinned = new Set(current);
  return new Set(order).size === order.length && order.every((id) => pinned.has(id));
}

async function pinnedSpaces(
  pages: PageRepository,
  workspaceId: string,
  memberId: string,
): Promise<readonly SpaceView[]> {
  const pins = await pages.listPins(workspaceId, memberId);
  const live = new Map((await pages.listLiveSpaces(workspaceId)).map((s) => [s.id, s]));
  return pins.flatMap((id) => {
    const space = live.get(id);
    return space === undefined ? [] : [toSpaceView(space)];
  });
}

/**
 * The spaces a member shows on home and in the rail. Pins belong to the member: any role may keep
 * them, and nobody else reads them.
 */
export function createPinUseCases(deps: PageUseCaseDeps) {
  const { pages } = deps;
  const auditDeps = auditDepsOf(deps);

  async function listPins(ctx: CallContext): Promise<readonly SpaceView[]> {
    const member = await readAccess(deps, ctx);
    return pinnedSpaces(pages, ctx.workspaceId, member.userId);
  }

  async function changePins(
    ctx: CallContext,
    action: SpaceAuditAction,
    target: { readonly kind: string; readonly id: string },
    next: (current: readonly string[]) => readonly string[],
  ): Promise<readonly SpaceView[]> {
    const member = await readAccess(deps, ctx);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action,
      app: PLATFORM_APP,
      target,
      async run(tx) {
        const current = await tx.pages.listPins(ctx.workspaceId, member.userId);
        const wanted = next(current);
        const view = () => pinnedSpaces(tx.pages, ctx.workspaceId, member.userId);
        if (sameOrder(current, wanted)) return unchanged(await view());
        await tx.pages.replacePins(ctx.workspaceId, member.userId, wanted);
        return changed(await view(), { summary: { spaceIds: [...wanted] } });
      },
    });
  }

  async function requireSpace(ctx: CallContext, spaceId: string): Promise<string> {
    await readAccess(deps, ctx);
    const space = await pages.findSpace(ctx.workspaceId, requireId(spaceId));
    if (space === null) throw new NotFoundError();
    return space.id;
  }

  async function pinSpace(ctx: CallContext, spaceId: string): Promise<readonly SpaceView[]> {
    const id = await requireSpace(ctx, spaceId);
    return changePins(ctx, SPACE_AUDIT_ACTIONS.pinned, spaceTarget(id), (current) =>
      current.includes(id) ? current : [...current, id],
    );
  }

  async function unpinSpace(ctx: CallContext, spaceId: string): Promise<readonly SpaceView[]> {
    const id = await requireSpace(ctx, spaceId);
    return changePins(ctx, SPACE_AUDIT_ACTIONS.unpinned, spaceTarget(id), (current) =>
      current.filter((pinned) => pinned !== id),
    );
  }

  /**
   * `spaceIds` names pinned spaces once each, in the new order. Pins it leaves out (a space in
   * the trash, which the list does not show) keep their place after them.
   */
  async function reorderPins(
    ctx: CallContext,
    spaceIds: readonly string[],
  ): Promise<readonly SpaceView[]> {
    const target = { kind: PINS_TARGET_KIND, id: ctx.workspaceId };
    return changePins(ctx, SPACE_AUDIT_ACTIONS.pinsReordered, target, (current) => {
      if (!isOrderOf(current, spaceIds)) {
        throw invalid("spaceIds", "Send pinned spaces only, each once, in the new order.");
      }
      return [...spaceIds, ...current.filter((id) => !spaceIds.includes(id))];
    });
  }

  return { listPins, pinSpace, unpinSpace, reorderPins };
}

export type PinUseCases = ReturnType<typeof createPinUseCases>;
