import { describe, expect, test } from "bun:test";
import {
  AppError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  UnprocessableError,
} from "@anbase/errors";
import { AI_JUDGE_ERROR_CODES, AI_JUDGE_LIMITS } from "@khizana/shared/host";
import { AI_JUDGE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import { APP, createJudgeHarness, RUBRIC } from "../testing/judge-harness";
import { judgeInvalidOutput, judgeRefused, judgeUnavailable } from "./ai-judge-errors";

const TEXT = "Thanks for flagging that. I will confirm the date by Friday.";
const input = { rubricId: RUBRIC.id, text: TEXT };

async function rejection(work: Promise<unknown>): Promise<AppError> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

describe("judge use cases", () => {
  test("returns one verdict per criterion in the rubric's order and records cost, not text", async () => {
    const h = createJudgeHarness();
    h.judge.reply({
      verdicts: [
        { criterion: "commit", verdict: "partly", note: "No date." },
        { criterion: "acknowledge", verdict: "hit", note: "Thanks first." },
      ],
      coaching: "Name a day.",
      inputTokens: 120,
      outputTokens: 60,
      costMicroUsd: 1_680,
    });
    const result = await h.useCases.judgeText(h.ctx(), APP, input);
    expect(result.verdicts.map((v) => v.criterion)).toEqual(["acknowledge", "commit"]);
    expect(result.coaching).toBe("Name a day.");
    const [event] = h.audit.events;
    expect(event?.action).toBe(AI_JUDGE_AUDIT_ACTIONS.judged);
    expect(JSON.stringify(event)).not.toContain("Thanks for flagging");
    expect(event?.summary).toEqual({ inputTokens: 120, outputTokens: 60, costMicroUsd: 1_680 });
  });

  test("an answer missing, repeating or inventing a criterion is not usable", async () => {
    const h = createJudgeHarness();
    const make = (criteria: string[]) => ({
      verdicts: criteria.map((criterion) => ({ criterion, verdict: "hit" as const, note: "" })),
      coaching: "",
      inputTokens: 1,
      outputTokens: 1,
      costMicroUsd: 1,
    });
    for (const criteria of [
      ["acknowledge"],
      ["acknowledge", "acknowledge"],
      ["acknowledge", "commit", "extra"],
    ]) {
      h.judge.reply(make(criteria));
      const error = await rejection(h.useCases.judgeText(h.ctx(), APP, input));
      expect(error.code).toBe(AI_JUDGE_ERROR_CODES.invalidOutput);
    }
    expect(h.audit.events).toHaveLength(0);
  });

  test("text that is empty or too long is refused before any model call", async () => {
    const h = createJudgeHarness();
    expect(
      await rejection(h.useCases.judgeText(h.ctx(), APP, { ...input, text: "   " })),
    ).toBeInstanceOf(UnprocessableError);
    const long = "x".repeat(AI_JUDGE_LIMITS.textMaxChars + 1);
    expect(
      await rejection(h.useCases.judgeText(h.ctx(), APP, { ...input, text: long })),
    ).toBeInstanceOf(UnprocessableError);
    expect(h.judge.requests).toHaveLength(0);
  });

  test("an unknown rubric, an unreachable app and an actor with no member are refused", async () => {
    const h = createJudgeHarness();
    expect(
      await rejection(h.useCases.judgeText(h.ctx(), APP, { ...input, rubricId: "nope" })),
    ).toBeInstanceOf(NotFoundError);
    const closed = createJudgeHarness({ accessibleApps: [] });
    expect(await rejection(closed.useCases.judgeText(closed.ctx(), APP, input))).toBeInstanceOf(
      NotFoundError,
    );
    const agent = h.ctx("a", {
      actor: { kind: "mcp_client", id: "t", userId: null, label: "agent" },
    });
    expect(await rejection(h.useCases.judgeText(agent, APP, input))).toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  test("the per-member hourly limit holds, then lifts with the window", async () => {
    const h = createJudgeHarness({ perHour: 2 });
    await h.useCases.judgeText(h.ctx(), APP, input);
    await h.useCases.judgeText(h.ctx(), APP, input);
    expect(await rejection(h.useCases.judgeText(h.ctx(), APP, input))).toBeInstanceOf(
      RateLimitedError,
    );
    h.setNow(new Date("2026-11-08T11:30:00.000Z"));
    await h.useCases.judgeText(h.ctx(), APP, input);
  });

  test("the daily spend cap stops further calls until the next UTC day", async () => {
    const h = createJudgeHarness({ dailySpendCapMicroUsd: 3_000 });
    await h.useCases.judgeText(h.ctx(), APP, input);
    await h.useCases.judgeText(h.ctx(), APP, input);
    const error = await rejection(h.useCases.judgeText(h.ctx(), APP, input));
    expect(error.code).toBe(AI_JUDGE_ERROR_CODES.dailyCap);
    expect(error).toBeInstanceOf(RateLimitedError);
    h.setNow(new Date("2026-11-09T00:00:01.000Z"));
    await h.useCases.judgeText(h.ctx(), APP, input);
  });

  test("a failing model call spends nothing and leaves one failure row without text", async () => {
    const h = createJudgeHarness({ dailySpendCapMicroUsd: 1_000 });
    h.judge.reply(judgeUnavailable());
    const error = await rejection(h.useCases.judgeText(h.ctx(), APP, input));
    expect(error.code).toBe(AI_JUDGE_ERROR_CODES.unavailable);
    expect(h.audit.events.map((event) => event.result)).toEqual(["failure"]);
    expect(JSON.stringify(h.audit.events)).not.toContain("Thanks for flagging");
    await h.useCases.judgeText(h.ctx(), APP, input);
  });

  test("a call the vendor billed but could not use still counts against the cap", async () => {
    const h = createJudgeHarness({ dailySpendCapMicroUsd: 2_400 });
    h.judge.reply(judgeRefused(1_500));
    h.judge.reply(judgeInvalidOutput(1_500));
    expect((await rejection(h.useCases.judgeText(h.ctx(), APP, input))).code).toBe(
      AI_JUDGE_ERROR_CODES.refused,
    );
    expect((await rejection(h.useCases.judgeText(h.ctx(), APP, input))).code).toBe(
      AI_JUDGE_ERROR_CODES.dailyCap,
    );
    expect(h.audit.events.map((event) => event.result)).toEqual(["failure"]);
  });

  test("a reservation is released when the call was not billed", async () => {
    const h = createJudgeHarness({ dailySpendCapMicroUsd: 1_000 });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      h.judge.reply(judgeUnavailable());
      const error = await rejection(h.useCases.judgeText(h.ctx(), APP, input));
      expect(error.code).toBe(AI_JUDGE_ERROR_CODES.unavailable);
    }
  });

  test("an answer that cannot be used is still paid for", async () => {
    const h = createJudgeHarness({ dailySpendCapMicroUsd: 2_000 });
    h.judge.reply({
      verdicts: [],
      coaching: "",
      inputTokens: 1,
      outputTokens: 1,
      costMicroUsd: 1_500,
    });
    expect((await rejection(h.useCases.judgeText(h.ctx(), APP, input))).code).toBe(
      AI_JUDGE_ERROR_CODES.invalidOutput,
    );
    expect((await rejection(h.useCases.judgeText(h.ctx(), APP, input))).code).toBe(
      AI_JUDGE_ERROR_CODES.dailyCap,
    );
  });

  test("limits follow the person across workspaces, not the workspace", async () => {
    const h = createJudgeHarness({ perHour: 2, dailySpendCapMicroUsd: 3_000 });
    const elsewhere = h.ctx("user-alice", { workspaceId: "ws-2" });
    await h.useCases.judgeText(h.ctx(), APP, input);
    await h.useCases.judgeText(elsewhere, APP, input);
    expect(await rejection(h.useCases.judgeText(h.ctx(), APP, input))).toBeInstanceOf(
      RateLimitedError,
    );
    expect(await rejection(h.useCases.judgeText(elsewhere, APP, input))).toBeInstanceOf(
      RateLimitedError,
    );
  });

  test("the deployment-wide cap stops everyone once it is reached", async () => {
    const h = createJudgeHarness({ globalDailySpendCapMicroUsd: 2_500 });
    await h.useCases.judgeText(h.ctx("user-alice"), APP, input);
    await h.useCases.judgeText(h.ctx("user-bob"), APP, input);
    const error = await rejection(h.useCases.judgeText(h.ctx("user-carol"), APP, input));
    expect(error.code).toBe(AI_JUDGE_ERROR_CODES.globalCap);
  });
});
