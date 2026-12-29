import type { JsonValue } from "@anbase/errors";
import type { ReviewAlgorithmKind, ReviewGrade } from "@khizana/shared/host";
import type { AuditedScope } from "../../audit/core/run-audited";

export interface ReviewScope {
  readonly workspaceId: string;
  readonly userId: string;
  readonly app: string;
}

export interface ReviewItemKey extends ReviewScope {
  readonly itemKind: string;
  readonly itemId: string;
}

export interface ReviewCard extends ReviewItemKey {
  readonly algorithm: ReviewAlgorithmKind;
  readonly algorithmVersion: string;
  readonly state: JsonValue;
  readonly dueAt: Date;
  readonly reps: number;
  readonly lapses: number;
  readonly lastGrade: ReviewGrade;
  readonly lastReviewedAt: Date;
}

export interface ReviewLogEntry extends ReviewItemKey {
  readonly grade: ReviewGrade;
  readonly algorithm: ReviewAlgorithmKind;
  readonly algorithmVersion: string;
  readonly log: JsonValue;
  readonly reviewedAt: Date;
}

export interface ReviewRepository {
  find(key: ReviewItemKey): Promise<ReviewCard | null>;
  /** Insert or replace the item's card. */
  save(card: ReviewCard): Promise<void>;
  appendLog(entry: ReviewLogEntry): Promise<void>;
  /** Cards due at or before `now`, earliest first. */
  due(scope: ReviewScope, now: Date, limit: number): Promise<readonly ReviewCard[]>;
  /** Removes the card and its log; false when the item had none. */
  forget(key: ReviewItemKey): Promise<boolean>;
  /** Removes every card and log of the member for the app; the number of cards removed. */
  reset(scope: ReviewScope): Promise<number>;
}

export interface ReviewTxScope extends AuditedScope {
  readonly reviews: ReviewRepository;
}
