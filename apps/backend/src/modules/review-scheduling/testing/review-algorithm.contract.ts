import { describe, expect, test } from "bun:test";
import type { ReviewAlgorithm } from "../application/review-algorithm";

const NOW = new Date("2026-11-08T00:00:00.000Z");
const DAY_MS = 86_400_000;

export function describeReviewAlgorithmContract(name: string, make: () => ReviewAlgorithm) {
  describe(`${name} review algorithm contract`, () => {
    test("a first review schedules the item after now and counts one rep", async () => {
      const algorithm = make();
      const outcome = await algorithm.review(null, "good", NOW);
      expect(outcome.dueAt.getTime()).toBeGreaterThan(NOW.getTime());
      expect(outcome.reps).toBe(1);
      expect(outcome.lapses).toBe(0);
    });

    test("a better grade never schedules sooner than a worse one", async () => {
      const algorithm = make();
      const due = async (grade: "again" | "hard" | "good" | "easy") =>
        (await algorithm.review(null, grade, NOW)).dueAt.getTime();
      expect(await due("again")).toBeLessThanOrEqual(await due("hard"));
      expect(await due("hard")).toBeLessThanOrEqual(await due("good"));
      expect(await due("good")).toBeLessThanOrEqual(await due("easy"));
    });

    test("stored state survives a JSON round trip and keeps scheduling", async () => {
      const algorithm = make();
      const first = await algorithm.review(null, "good", NOW);
      const restored = JSON.parse(
        JSON.stringify({ state: first.state, algorithmVersion: first.algorithmVersion }),
      );
      const second = await algorithm.review(restored, "good", first.dueAt);
      expect(second.reps).toBe(2);
      expect(second.dueAt.getTime() - first.dueAt.getTime()).toBeGreaterThan(
        first.dueAt.getTime() - NOW.getTime(),
      );
    });

    test("forgetting an item that was due counts a lapse", async () => {
      const algorithm = make();
      let memory = await algorithm.review(null, "good", NOW);
      memory = await algorithm.review(memory, "good", memory.dueAt);
      const lapsed = await algorithm.review(
        memory,
        "again",
        new Date(memory.dueAt.getTime() + DAY_MS),
      );
      expect(lapsed.lapses).toBe(1);
    });

    test("the same input gives the same due date", async () => {
      const algorithm = make();
      const a = (await algorithm.review(null, "hard", NOW)).dueAt.getTime();
      const b = (await algorithm.review(null, "hard", NOW)).dueAt.getTime();
      expect(a).toBe(b);
    });

    test("an unreadable stored state is refused", async () => {
      const algorithm = make();
      expect(() =>
        algorithm.review({ state: { nonsense: true }, algorithmVersion: "x" }, "good", NOW),
      ).toThrow();
    });
  });
}
