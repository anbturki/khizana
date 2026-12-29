import type { AuditedScope } from "../../audit/core/run-audited";

export interface SpendDay {
  readonly userId: string;
  /** UTC calendar day, YYYY-MM-DD. */
  readonly day: string;
}

export interface SpendCaps {
  /** Millionths of a dollar one person may spend per day, across every workspace. */
  readonly perUser: number;
  /** Millionths of a dollar the whole deployment may spend per day. */
  readonly global: number;
}

export const RESERVATION_OUTCOMES = ["reserved", "user_cap", "global_cap"] as const;
export type ReservationOutcome = (typeof RESERVATION_OUTCOMES)[number];

/** Spend is kept per person, not per workspace, so creating or deleting a workspace never resets a limit. */
export interface SpendRepository {
  /**
   * Adds `microUsd` to the person's day only while it stays within the caps. The per-person check
   * is a single atomic statement; the deployment total is checked just before it and may overshoot
   * by what concurrent calls reserve at once.
   */
  tryReserve(day: SpendDay, microUsd: number, caps: SpendCaps): Promise<ReservationOutcome>;
  /** Replaces a reservation with what the call really cost; never takes the day below zero. */
  settle(day: SpendDay, reservedMicroUsd: number, actualMicroUsd: number): Promise<void>;
  spentMicroUsd(day: SpendDay): Promise<number>;
}

export type JudgeTxScope = AuditedScope;
