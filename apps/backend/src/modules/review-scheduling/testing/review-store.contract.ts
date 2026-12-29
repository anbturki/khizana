import { describe, expect, test } from "bun:test";
import type { ReviewCard, ReviewLogEntry, ReviewRepository } from "../application/review-store";

export interface ReviewStoreHarness {
  readonly reviews: ReviewRepository;
  members(): Promise<{
    readonly workspaceId: string;
    readonly alice: string;
    readonly bob: string;
  }>;
  logCount(card: ReviewCard): Promise<number>;
}

export type WithReviewStore = (
  work: (harness: ReviewStoreHarness) => Promise<void>,
) => Promise<void>;

const AT = new Date("2026-11-08T10:00:00.000Z");
const HOUR_MS = 3_600_000;

function cardFor(
  workspaceId: string,
  userId: string,
  overrides: Partial<ReviewCard> = {},
): ReviewCard {
  return {
    workspaceId,
    userId,
    app: "practice",
    itemKind: "reply",
    itemId: "r1",
    algorithm: "fsrs",
    algorithmVersion: "6.0.0",
    state: { stability: 1.5, nested: { ok: true } },
    dueAt: new Date(AT.getTime() + HOUR_MS),
    reps: 1,
    lapses: 0,
    lastGrade: "good",
    lastReviewedAt: AT,
    ...overrides,
  };
}

function logFor(card: ReviewCard): ReviewLogEntry {
  const { workspaceId, userId, app, itemKind, itemId, algorithm, algorithmVersion } = card;
  return {
    workspaceId,
    userId,
    app,
    itemKind,
    itemId,
    algorithm,
    algorithmVersion,
    grade: "good",
    log: { rating: 3 },
    reviewedAt: AT,
  };
}

export function describeReviewStoreContract(name: string, withStore: WithReviewStore) {
  describe(`${name} review store contract`, () => {
    test("save inserts, then replaces, and find reads the json state back", async () => {
      await withStore(async ({ reviews, members }) => {
        const { workspaceId, alice } = await members();
        const first = cardFor(workspaceId, alice);
        await reviews.save(first);
        expect(await reviews.find(first)).toEqual(first);
        const second = { ...first, reps: 2, lastGrade: "easy" as const, state: { stability: 4 } };
        await reviews.save(second);
        expect(await reviews.find(first)).toEqual(second);
      });
    });

    test("due is scoped to the member and app, earliest first, capped", async () => {
      await withStore(async ({ reviews, members }) => {
        const { workspaceId, alice, bob } = await members();
        const early = cardFor(workspaceId, alice, {
          itemId: "a",
          dueAt: new Date(AT.getTime() - 2 * HOUR_MS),
        });
        const late = cardFor(workspaceId, alice, {
          itemId: "b",
          dueAt: new Date(AT.getTime() - HOUR_MS),
        });
        const future = cardFor(workspaceId, alice, { itemId: "c" });
        const otherApp = cardFor(workspaceId, alice, {
          itemId: "d",
          app: "other",
          dueAt: new Date(AT.getTime() - HOUR_MS),
        });
        const otherMember = cardFor(workspaceId, bob, {
          itemId: "e",
          dueAt: new Date(AT.getTime() - HOUR_MS),
        });
        for (const card of [late, future, otherApp, otherMember, early]) await reviews.save(card);
        const scope = { workspaceId, userId: alice, app: "practice" };
        expect((await reviews.due(scope, AT, 10)).map((c) => c.itemId)).toEqual(["a", "b"]);
        expect(await reviews.due(scope, AT, 1)).toHaveLength(1);
      });
    });

    test("forget removes the card and its log and reports whether it existed", async () => {
      await withStore(async ({ reviews, members, logCount }) => {
        const { workspaceId, alice } = await members();
        const card = cardFor(workspaceId, alice);
        await reviews.save(card);
        await reviews.appendLog(logFor(card));
        expect(await logCount(card)).toBe(1);
        expect(await reviews.forget(card)).toBe(true);
        expect(await reviews.find(card)).toBeNull();
        expect(await logCount(card)).toBe(0);
        expect(await reviews.forget(card)).toBe(false);
      });
    });

    test("reset clears one member's app and leaves others alone", async () => {
      await withStore(async ({ reviews, members }) => {
        const { workspaceId, alice, bob } = await members();
        const mine = cardFor(workspaceId, alice);
        const theirs = cardFor(workspaceId, bob);
        const otherApp = cardFor(workspaceId, alice, { app: "other" });
        for (const card of [mine, theirs, otherApp]) await reviews.save(card);
        expect(await reviews.reset({ workspaceId, userId: alice, app: "practice" })).toBe(1);
        expect(await reviews.find(mine)).toBeNull();
        expect(await reviews.find(theirs)).not.toBeNull();
        expect(await reviews.find(otherApp)).not.toBeNull();
      });
    });
  });
}
