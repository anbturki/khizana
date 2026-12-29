import { NotFoundError, UnauthenticatedError, UnprocessableError } from "@anbase/errors";
import {
  DEFAULT_REVIEW_ALGORITHM,
  PLATFORM_APP,
  REVIEW_GRADES,
  REVIEW_ITEM_PATTERN,
  REVIEW_LIMITS,
  type ReviewGrade,
} from "@khizana/shared/host";
import { REVIEW_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited, unchanged } from "../../audit/core/run-audited";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { ReviewAlgorithms } from "./review-algorithm";
import type { ReviewCard, ReviewItemKey, ReviewRepository, ReviewTxScope } from "./review-store";

const ITEM_TARGET_KIND = "review_item";
const APP_TARGET_KIND = "app";

export interface ReviewItem {
  readonly itemKind: string;
  readonly itemId: string;
}

export interface ReviewState {
  readonly itemKind: string;
  readonly itemId: string;
  readonly dueAt: Date;
  readonly reps: number;
  readonly lapses: number;
  readonly lastGrade: ReviewGrade;
}

export interface ReviewUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly algorithms: ReviewAlgorithms;
  /** Reads outside a transaction. */
  readonly reviews: ReviewRepository;
  readonly uow: UnitOfWork<ReviewTxScope>;
  readonly failureSink: AuditPort;
  readonly now: () => Date;
}

type WorkspaceCall = AuditedCall & { readonly workspaceId: string };

function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

function memberId(ctx: CallContext): string {
  const { userId } = ctx.actor;
  if (userId === null) throw new UnauthenticatedError();
  return userId;
}

function checkItem(item: ReviewItem): void {
  if (!REVIEW_ITEM_PATTERN.test(item.itemKind)) throw invalid("itemKind", "Not a valid item kind.");
  if (!REVIEW_ITEM_PATTERN.test(item.itemId)) throw invalid("itemId", "Not a valid item id.");
}

function toState(card: ReviewCard): ReviewState {
  const { itemKind, itemId, dueAt, reps, lapses, lastGrade } = card;
  return { itemKind, itemId, dueAt, reps, lapses, lastGrade };
}

function itemTarget(app: string, item: ReviewItem): AuditTarget {
  return { kind: ITEM_TARGET_KIND, id: `${app}/${item.itemKind}/${item.itemId}` };
}

/** The member's own scheduling state for items an app names; the host never learns what an item is. */
export function createReviewUseCases(deps: ReviewUseCaseDeps) {
  const { appAccess, algorithms, reviews } = deps;
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.now };

  async function scopeFor(ctx: CallContext, app: string) {
    const userId = memberId(ctx);
    const access = await appAccess.forCaller(ctx);
    if (!access.accessible.has(app)) throw new NotFoundError();
    return { workspaceId: ctx.workspaceId, userId, app };
  }

  async function record(
    ctx: CallContext,
    app: string,
    item: ReviewItem,
    grade: ReviewGrade,
  ): Promise<ReviewState> {
    if (!REVIEW_GRADES.includes(grade)) throw invalid("grade", "Not a valid grade.");
    checkItem(item);
    const scope = await scopeFor(ctx, app);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: REVIEW_AUDIT_ACTIONS.recorded,
      app: PLATFORM_APP,
      target: itemTarget(app, item),
      async run(tx) {
        const key: ReviewItemKey = { ...scope, ...item };
        const previous = await tx.reviews.find(key);
        const algorithm = algorithms[previous?.algorithm ?? DEFAULT_REVIEW_ALGORITHM];
        const reviewedAt = deps.now();
        const outcome = await algorithm.review(previous, grade, reviewedAt);
        const card: ReviewCard = {
          ...key,
          algorithm: algorithm.kind,
          algorithmVersion: outcome.algorithmVersion,
          state: outcome.state,
          dueAt: outcome.dueAt,
          reps: outcome.reps,
          lapses: outcome.lapses,
          lastGrade: grade,
          lastReviewedAt: reviewedAt,
        };
        await tx.reviews.save(card);
        await tx.reviews.appendLog({
          ...key,
          grade,
          algorithm: algorithm.kind,
          algorithmVersion: outcome.algorithmVersion,
          log: outcome.log,
          reviewedAt,
        });
        return changed(toState(card), {
          summary: { grade, dueAt: outcome.dueAt.toISOString(), reps: outcome.reps },
        });
      },
    });
  }

  async function due(
    ctx: CallContext,
    app: string,
    limit?: number,
  ): Promise<readonly ReviewState[]> {
    const scope = await scopeFor(ctx, app);
    const page = Math.min(limit ?? REVIEW_LIMITS.dueDefaultPageSize, REVIEW_LIMITS.dueMaxPageSize);
    const cards = await reviews.due(scope, deps.now(), Math.max(page, 1));
    return cards.map(toState);
  }

  async function forget(ctx: CallContext, app: string, item: ReviewItem): Promise<void> {
    checkItem(item);
    const scope = await scopeFor(ctx, app);
    const call: WorkspaceCall = ctx;
    await runAudited(auditDeps, call, {
      action: REVIEW_AUDIT_ACTIONS.forgotten,
      app: PLATFORM_APP,
      target: itemTarget(app, item),
      async run(tx) {
        const removed = await tx.reviews.forget({ ...scope, ...item });
        return removed ? changed(undefined) : unchanged(undefined);
      },
    });
  }

  /** Clears the member's progress for one app; callers confirm with the member first. */
  async function reset(ctx: CallContext, app: string): Promise<number> {
    const scope = await scopeFor(ctx, app);
    const call: WorkspaceCall = ctx;
    return runAudited(auditDeps, call, {
      action: REVIEW_AUDIT_ACTIONS.reset,
      app: PLATFORM_APP,
      target: { kind: APP_TARGET_KIND, id: app },
      async run(tx) {
        const removed = await tx.reviews.reset(scope);
        if (removed === 0) return unchanged(0);
        return changed(removed, { summary: { removed } });
      },
    });
  }

  return { record, due, forget, reset };
}

export type ReviewUseCases = ReturnType<typeof createReviewUseCases>;
