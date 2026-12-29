import {
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  UnprocessableError,
} from "@anbase/errors";
import type { RateLimiterPort } from "@anbase/rate-limit";
import { AI_JUDGE_LIMITS, PLATFORM_APP } from "@khizana/shared/host";
import { AI_JUDGE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import type { AuditPort } from "../../audit/core/audit-port";
import { type AuditedCall, changed, runAudited } from "../../audit/core/run-audited";
import type { AppAccessPort } from "../../shared/app-access-port";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { AiJudge, JudgeRubric, RawJudgement, RubricCatalog } from "./ai-judge";
import {
  dailyCapReached,
  globalCapReached,
  JudgeFailure,
  judgeInvalidOutput,
} from "./ai-judge-errors";
import type { JudgeTxScope, SpendRepository } from "./spend-store";

const RUBRIC_TARGET_KIND = "rubric";
const DAY_LENGTH = 10;
const DAY_MS = 86_400_000;
const RATE_KEY_PREFIX = "ai_judge";
const RATE_KEY_SEPARATOR = ":";

export interface Judgement {
  readonly verdicts: RawJudgement["verdicts"];
  readonly coaching: string;
}

export interface JudgeUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly rubrics: RubricCatalog;
  readonly judge: AiJudge;
  readonly spend: SpendRepository;
  readonly uow: UnitOfWork<JudgeTxScope>;
  readonly failureSink: AuditPort;
  /** Counted per person across workspaces: `AI_JUDGE_LIMITS.perMemberPerHour` per `rateWindowMs`. */
  readonly rateLimiter: RateLimiterPort;
  readonly dailySpendCapMicroUsd: number;
  readonly globalDailySpendCapMicroUsd: number;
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

function utcDay(at: Date): string {
  return at.toISOString().slice(0, DAY_LENGTH);
}

function msUntilNextUtcDay(at: Date): number {
  return DAY_MS - (at.getTime() % DAY_MS);
}

/** One verdict per criterion, in the rubric's order; anything else is not an answer Khizana can use. */
function toJudgement(rubric: JudgeRubric, raw: RawJudgement): Judgement {
  const byCriterion = new Map(raw.verdicts.map((verdict) => [verdict.criterion, verdict]));
  if (byCriterion.size !== raw.verdicts.length) throw judgeInvalidOutput();
  const verdicts = rubric.criteria.map((criterion) => byCriterion.get(criterion.id));
  const complete = verdicts.flatMap((verdict) => (verdict === undefined ? [] : [verdict]));
  if (complete.length !== rubric.criteria.length || raw.verdicts.length !== complete.length) {
    throw judgeInvalidOutput();
  }
  return { verdicts: complete, coaching: raw.coaching };
}

/** Advice on text the member typed. It never changes a score or any stored state, and no text is stored. */
export function createJudgeUseCases(deps: JudgeUseCaseDeps) {
  const auditDeps = { uow: deps.uow, failureSink: deps.failureSink, clock: deps.now };

  async function judgeText(
    ctx: CallContext,
    app: string,
    input: { readonly rubricId: string; readonly text: string },
  ): Promise<Judgement> {
    const userId = memberId(ctx);
    const access = await deps.appAccess.forCaller(ctx);
    if (!access.accessible.has(app)) throw new NotFoundError();
    const rubric = deps.rubrics.find(app, input.rubricId);
    if (rubric === null) throw new NotFoundError();
    const text = input.text.trim();
    if (text === "") throw invalid("text", "There is nothing to check.");
    if (text.length > AI_JUDGE_LIMITS.textMaxChars) {
      throw invalid("text", `At most ${AI_JUDGE_LIMITS.textMaxChars} characters.`);
    }

    const rate = await deps.rateLimiter.admit([RATE_KEY_PREFIX, userId].join(RATE_KEY_SEPARATOR));
    if (!rate.allowed) throw new RateLimitedError(rate.retryAfterMs);

    const at = deps.now();
    const day = { userId, day: utcDay(at) };
    const request = { rubric, text };
    const reserved = deps.judge.maxCostMicroUsd(request);
    const reservation = await deps.spend.tryReserve(day, reserved, {
      perUser: deps.dailySpendCapMicroUsd,
      global: deps.globalDailySpendCapMicroUsd,
    });
    if (reservation === "user_cap") throw dailyCapReached(msUntilNextUtcDay(at));
    if (reservation === "global_cap") throw globalCapReached(msUntilNextUtcDay(at));

    const call: WorkspaceCall = ctx;
    const target = { kind: RUBRIC_TARGET_KIND, id: `${app}/${rubric.id}` };
    let raw: RawJudgement;
    try {
      raw = await deps.judge.judge(request);
    } catch (error) {
      await deps.spend.settle(
        day,
        reserved,
        error instanceof JudgeFailure ? error.billedMicroUsd : 0,
      );
      await runAudited(auditDeps, call, {
        action: AI_JUDGE_AUDIT_ACTIONS.judged,
        app: PLATFORM_APP,
        target,
        run: async () => {
          throw error;
        },
      });
      throw error;
    }
    await deps.spend.settle(day, reserved, raw.costMicroUsd);
    const judgement = toJudgement(rubric, raw);
    await runAudited(auditDeps, call, {
      action: AI_JUDGE_AUDIT_ACTIONS.judged,
      app: PLATFORM_APP,
      target,
      run: async () =>
        changed(undefined, {
          summary: {
            inputTokens: raw.inputTokens,
            outputTokens: raw.outputTokens,
            costMicroUsd: raw.costMicroUsd,
          },
        }),
    });
    return judgement;
  }

  return { judgeText };
}

export type JudgeUseCases = ReturnType<typeof createJudgeUseCases>;
