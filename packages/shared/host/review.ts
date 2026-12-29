export const REVIEW_ALGORITHM_KINDS = ["fsrs"] as const;
export type ReviewAlgorithmKind = (typeof REVIEW_ALGORITHM_KINDS)[number];
export const DEFAULT_REVIEW_ALGORITHM = "fsrs" satisfies ReviewAlgorithmKind;

export const REVIEW_GRADES = ["again", "hard", "good", "easy"] as const;
export type ReviewGrade = (typeof REVIEW_GRADES)[number];

export const REVIEW_ITEM_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;
export const REVIEW_LIMITS = { dueMaxPageSize: 100, dueDefaultPageSize: 20 } as const;
