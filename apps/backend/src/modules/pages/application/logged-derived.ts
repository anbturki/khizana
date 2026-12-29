import type { Logger } from "@anbase/logger";
import type { CallContext } from "../../shared/call-context";
import type { PageDerivedData } from "./page-derived";

export const DERIVED_STEPS = {
  saved: "saved",
  archived: "archived",
  restored: "restored",
} as const;
export type DerivedStep = (typeof DERIVED_STEPS)[keyof typeof DERIVED_STEPS];
export const DERIVED_FAILURE_MESSAGE = "page derived data could not be updated";

/**
 * The page write has committed by the time this runs, so a failure here is logged and the save
 * still answers as stored; the derived data catches up on the page's next save.
 */
export function withLoggedFailures(derived: PageDerivedData, logger: Logger): PageDerivedData {
  async function guarded(
    ctx: CallContext,
    step: DerivedStep,
    pageIds: readonly string[],
    work: () => Promise<void>,
  ): Promise<void> {
    try {
      await work();
    } catch (error) {
      logger.warn(
        { err: error, step, pageIds, workspaceId: ctx.workspaceId, requestId: ctx.requestId },
        DERIVED_FAILURE_MESSAGE,
      );
    }
  }

  return {
    saved: (ctx, source) =>
      guarded(ctx, DERIVED_STEPS.saved, [source.id], () => derived.saved(ctx, source)),
    archived: (ctx, pageIds) =>
      guarded(ctx, DERIVED_STEPS.archived, pageIds, () => derived.archived(ctx, pageIds)),
    restored: (ctx, sources) =>
      guarded(
        ctx,
        DERIVED_STEPS.restored,
        sources.map((source) => source.id),
        () => derived.restored(ctx, sources),
      ),
  };
}
