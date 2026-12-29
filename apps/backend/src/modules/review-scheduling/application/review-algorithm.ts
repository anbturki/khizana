import type { JsonValue } from "@anbase/errors";
import type { ReviewAlgorithmKind, ReviewGrade } from "@khizana/shared/host";

export interface ReviewMemory {
  /** Opaque to everything but the algorithm that wrote it. */
  readonly state: JsonValue;
  readonly algorithmVersion: string;
}

export interface ReviewOutcome extends ReviewMemory {
  readonly dueAt: Date;
  readonly reps: number;
  readonly lapses: number;
  readonly log: JsonValue;
}

/** One way of turning a grade into the next due date; a second kind is a new file and a new constant. */
export interface ReviewAlgorithm {
  readonly kind: ReviewAlgorithmKind;
  /** `previous` is null for an item never reviewed. */
  review(previous: ReviewMemory | null, grade: ReviewGrade, now: Date): Promise<ReviewOutcome>;
}

export type ReviewAlgorithms = Readonly<Record<ReviewAlgorithmKind, ReviewAlgorithm>>;
