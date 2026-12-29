import { describe, expect, test } from "bun:test";
import { diffWords, scoreTone, segmentResults, segmentStatus, verdictText } from "./word-match";

describe("word diff", () => {
  test("an exact copy scores 100 and is exact", () => {
    const diff = diffWords("Could you share the logs?", "could you share the logs?");
    expect(diff.score).toBe(100);
    expect(diff.exact).toBe(false);
    expect(diff.near).toBe(1);
    const same = diffWords("Could you share the logs?", "Could you share the logs?");
    expect(same.exact).toBe(true);
    expect(verdictText(same)).toBe("Exact match. Word for word.");
  });

  test("extra words lower the score and missing words are marked", () => {
    const diff = diffWords("one two three four", "one three four five six");
    expect(diff.targetStates).toEqual(["ok", "miss", "ok", "ok"]);
    expect(diff.typedStates).toEqual(["ok", "ok", "ok", "extra", "extra"]);
    expect(diff.score).toBe(60);
    expect(verdictText(diff)).toBe("Not yet. 3 of 4 words matched, 2 extra.");
  });

  test("order matters, so a scramble scores low", () => {
    expect(diffWords("one two three four", "four three two one").score).toBe(25);
  });

  test("empty input scores zero", () => {
    expect(diffWords("", "anything").score).toBe(0);
    expect(diffWords("hello there", "").score).toBe(0);
  });

  test("tone follows the thresholds 90 and 60", () => {
    expect(scoreTone({ exact: false, score: 90 })).toBe("good");
    expect(scoreTone({ exact: false, score: 60 })).toBe("warn");
    expect(scoreTone({ exact: false, score: 59 })).toBe("bad");
  });

  test("each segment is hit, partly or missed by how many of its words appear", () => {
    const segments = [
      { move: "confirm", text: "We can start Monday." },
      { move: "next-step", text: "I will send the plan today." },
    ];
    const diff = diffWords(
      "We can start Monday. I will send the plan today.",
      "We can start Monday.",
    );
    const results = segmentResults(segments, diff);
    expect(results.map((r) => segmentStatus(r.ratio))).toEqual(["hit", "miss"]);
  });
});
