import type { JsonValue } from "@anbase/errors";
import type { ReviewGrade } from "@khizana/shared/host";
import { DefaultScheduler, Rating } from "ts-fsrs";
import { z } from "zod";
import type { ReviewAlgorithm, ReviewMemory } from "../application/review-algorithm";

export const FSRS_LIBRARY_VERSION = "6.0.0";

const GRADE_TO_RATING = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const satisfies Record<ReviewGrade, Rating>;

const dateField = z.coerce.date();
const storedCard = z.object({
  stability: z.number(),
  stabilityFast: z.number(),
  difficulty: z.number(),
  dueAt: dateField,
  lastReviewAt: dateField.nullable(),
  state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  scheduleStatus: z.enum(["new", "learning", "review"]),
  cardId: z.union([z.string(), z.number()]),
  reps: z.number().int(),
  lapses: z.number().int(),
  scheduledDays: z.number(),
  learningStep: z.number().int().optional(),
});

/** Stored JSON keeps dates as text; the library rejects a card whose dates are not `Date`. */
function revive(state: JsonValue) {
  return storedCard.parse(state);
}

/** The scheduler loads on first use, so the host can build this at startup without awaiting. */
export function createFsrsAlgorithm(): ReviewAlgorithm {
  let loading: ReturnType<typeof DefaultScheduler<"FSRS-7">> | null = null;
  const scheduler = () => {
    loading ??= DefaultScheduler<"FSRS-7">();
    return loading;
  };
  return {
    kind: "fsrs",
    async review(previous: ReviewMemory | null, grade, now) {
      const fsrs = await scheduler();
      const card = previous === null ? fsrs.newCard({ now }) : revive(previous.state);
      const result = fsrs.review({ card, grade: GRADE_TO_RATING[grade], now });
      return {
        state: JSON.parse(JSON.stringify(result.card)),
        algorithmVersion: FSRS_LIBRARY_VERSION,
        dueAt: result.card.dueAt,
        reps: result.card.reps,
        lapses: result.card.lapses,
        log: JSON.parse(JSON.stringify(result.revlog)),
      };
    },
  };
}
