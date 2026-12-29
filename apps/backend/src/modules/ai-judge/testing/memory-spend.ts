import type { SpendCaps, SpendDay, SpendRepository } from "../application/spend-store";

function id(day: SpendDay): string {
  return JSON.stringify([day.userId, day.day]);
}

export function createMemorySpend(): SpendRepository {
  const totals = new Map<string, number>();
  const spent = (day: SpendDay) => totals.get(id(day)) ?? 0;
  const globalSpent = (day: string) =>
    [...totals.entries()].reduce((sum, [key, value]) => {
      const [, entryDay] = JSON.parse(key);
      return entryDay === day ? sum + value : sum;
    }, 0);
  return {
    async tryReserve(day, microUsd, caps: SpendCaps) {
      if (globalSpent(day.day) + microUsd > caps.global) return "global_cap";
      if (spent(day) + microUsd > caps.perUser) return "user_cap";
      totals.set(id(day), spent(day) + microUsd);
      return "reserved";
    },
    async settle(day, reservedMicroUsd, actualMicroUsd) {
      totals.set(id(day), Math.max(0, spent(day) - reservedMicroUsd + actualMicroUsd));
    },
    async spentMicroUsd(day) {
      return spent(day);
    },
  };
}
