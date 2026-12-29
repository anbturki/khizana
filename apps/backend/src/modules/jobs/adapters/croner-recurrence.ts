import { Cron } from "croner";
import type { Recurrence } from "../core/recurrence";

// No callback is passed, so croner never arms a timer: it only parses and computes times.
const CRON_OPTIONS = { timezone: "UTC", mode: "5-part" } as const;

function parse(cron: string): Cron | null {
  try {
    return new Cron(cron, CRON_OPTIONS);
  } catch {
    return null;
  }
}

export function createCronerRecurrence(): Recurrence {
  return {
    valid: (cron) => parse(cron) !== null,
    next: (cron, after) => parse(cron)?.nextRun(after) ?? null,
  };
}
