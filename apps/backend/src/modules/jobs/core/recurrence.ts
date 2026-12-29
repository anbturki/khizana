export const RECURRENCE_KINDS = ["croner"] as const;
export type RecurrenceKind = (typeof RECURRENCE_KINDS)[number];

/** Five-field cron, always evaluated in UTC. */
export interface Recurrence {
  valid(cron: string): boolean;
  /** The first time strictly after `after`; null for an invalid cron or one that never fires. */
  next(cron: string, after: Date): Date | null;
}
