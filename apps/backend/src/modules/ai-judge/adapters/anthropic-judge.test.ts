import { describe, expect, test } from "bun:test";
import { AppError } from "@anbase/errors";
import { AI_JUDGE_ERROR_CODES } from "@khizana/shared/host";
import { JudgeFailure } from "../application/ai-judge-errors";
import { createAnthropicJudge } from "./anthropic-judge";

const REQUEST = {
  rubric: {
    id: "reply_structure",
    instructions: "Judge the structure.",
    criteria: [{ id: "acknowledge", description: "Acknowledges the point first." }],
  },
  text: "Thanks for raising that. We can ship it Friday.",
};

function messageBody(overrides: Record<string, unknown> = {}) {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content: [
      {
        type: "text",
        text: JSON.stringify({
          verdicts: [{ criterion: "acknowledge", verdict: "hit", note: "It thanks them first." }],
          coaching: "Add a date you are sure of.",
        }),
      },
    ],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 1_000, output_tokens: 200 },
    ...overrides,
  };
}

function judgeWith(respond: (body: unknown) => Response) {
  const seen: unknown[] = [];
  const judge = createAnthropicJudge({
    apiKey: "test-key",
    fetch: async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      seen.push(body);
      return respond(body);
    },
  });
  return { judge, seen };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function codeOf(work: Promise<unknown>): Promise<string | undefined> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppError) return error.code;
    throw error;
  }
  return undefined;
}

async function billedOf(work: Promise<unknown>): Promise<number | undefined> {
  try {
    await work;
  } catch (error) {
    if (error instanceof JudgeFailure) return error.billedMicroUsd;
    throw error;
  }
  return undefined;
}

describe("anthropic judge", () => {
  test("an answer that cannot be read is billed from the response's own usage", async () => {
    const junk = judgeWith(() =>
      json(messageBody({ content: [{ type: "text", text: "not json" }] })),
    );
    expect(await billedOf(junk.judge.judge(REQUEST))).toBe(8_000);
    const wrong = judgeWith(() =>
      json(messageBody({ content: [{ type: "text", text: JSON.stringify({ verdicts: "x" }) }] })),
    );
    expect(await billedOf(wrong.judge.judge(REQUEST))).toBe(8_000);
  });

  test("a server failure keeps the whole reservation because billing cannot be ruled out", async () => {
    const { judge } = judgeWith(() =>
      json({ type: "error", error: { type: "api_error", message: "x" } }, 500),
    );
    expect(await billedOf(judge.judge(REQUEST))).toBe(judge.maxCostMicroUsd(REQUEST));
  });

  test("a request the API rejects up front is free", async () => {
    const { judge } = judgeWith(() =>
      json({ type: "error", error: { type: "authentication_error", message: "x" } }, 401),
    );
    expect(await billedOf(judge.judge(REQUEST))).toBe(0);
  });

  test("the reservation bounds the input by bytes, so non-Latin text reserves more than ASCII", () => {
    const { judge } = judgeWith(() => json(messageBody()));
    const ascii = judge.maxCostMicroUsd({ ...REQUEST, text: "a".repeat(1_000) });
    const arabic = judge.maxCostMicroUsd({ ...REQUEST, text: "ع".repeat(1_000) });
    expect(arabic).toBeGreaterThan(ascii);
  });

  test("the reservation covers the largest call and grows with the text", () => {
    const { judge } = judgeWith(() => json(messageBody()));
    const short = judge.maxCostMicroUsd(REQUEST);
    const long = judge.maxCostMicroUsd({ ...REQUEST, text: "x".repeat(4_000) });
    expect(short).toBeGreaterThanOrEqual(80_000);
    expect(long).toBeGreaterThan(short);
  });

  test("returns validated verdicts with usage and cost, and wraps the text as data", async () => {
    const { judge, seen } = judgeWith(() => json(messageBody()));
    const result = await judge.judge(REQUEST);
    expect(result.verdicts).toEqual([
      { criterion: "acknowledge", verdict: "hit", note: "It thanks them first." },
    ]);
    expect(result.coaching).toBe("Add a date you are sure of.");
    expect(result.inputTokens).toBe(1_000);
    expect(result.costMicroUsd).toBe(8_000);
    const [body] = seen as { messages: { content: string }[]; model: string }[];
    expect(body?.model).toBe("claude-opus-5-5");
    expect(body?.messages[0]?.content).toContain("<typed_text>");
  });

  test("a refusal is reported as refused and still carries what the call cost", async () => {
    const { judge } = judgeWith(() => json(messageBody({ stop_reason: "refusal", content: [] })));
    expect(await codeOf(judge.judge(REQUEST))).toBe(AI_JUDGE_ERROR_CODES.refused);
    try {
      await judge.judge(REQUEST);
    } catch (error) {
      expect(error).toBeInstanceOf(JudgeFailure);
      if (error instanceof JudgeFailure) expect(error.billedMicroUsd).toBe(8_000);
    }
  });

  test("a cut-off or unreadable answer is invalid output", async () => {
    const cut = judgeWith(() => json(messageBody({ stop_reason: "max_tokens" })));
    expect(await codeOf(cut.judge.judge(REQUEST))).toBe(AI_JUDGE_ERROR_CODES.invalidOutput);
    const junk = judgeWith(() =>
      json(messageBody({ content: [{ type: "text", text: "not json" }] })),
    );
    expect(await codeOf(junk.judge.judge(REQUEST))).toBeDefined();
  });

  test("an API failure is unavailable and carries no vendor detail", async () => {
    const { judge } = judgeWith(() =>
      json({ type: "error", error: { type: "api_error", message: "secret upstream detail" } }, 500),
    );
    try {
      await judge.judge(REQUEST);
      throw new Error("expected a failure");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      if (error instanceof AppError) {
        expect(error.code).toBe(AI_JUDGE_ERROR_CODES.unavailable);
        expect(error.message).not.toContain("secret");
      }
    }
  });
});
