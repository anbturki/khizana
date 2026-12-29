import { aiSpend, type HostDbExecutor } from "@khizana/db/host";
import { and, eq, sql } from "drizzle-orm";
import type { SpendDay, SpendRepository } from "../application/spend-store";

function match(day: SpendDay) {
  return and(eq(aiSpend.userId, day.userId), eq(aiSpend.day, day.day));
}

async function spentOn(exec: HostDbExecutor, day: SpendDay): Promise<number> {
  const [row] = await exec
    .select({ microUsd: aiSpend.microUsd })
    .from(aiSpend)
    .where(match(day))
    .limit(1);
  return row?.microUsd ?? 0;
}

export function createDrizzleSpend(exec: HostDbExecutor): SpendRepository {
  return {
    async tryReserve(day, microUsd, caps) {
      const [total] = await exec
        .select({ microUsd: sql<number>`coalesce(sum(${aiSpend.microUsd}), 0)::bigint` })
        .from(aiSpend)
        .where(eq(aiSpend.day, day.day));
      if (Number(total?.microUsd ?? 0) + microUsd > caps.global) return "global_cap";
      if (microUsd > caps.perUser) return "user_cap";
      const rows = await exec
        .insert(aiSpend)
        .values({ userId: day.userId, day: day.day, microUsd, calls: 1 })
        .onConflictDoUpdate({
          target: [aiSpend.userId, aiSpend.day],
          set: {
            microUsd: sql`${aiSpend.microUsd} + ${microUsd}`,
            calls: sql`${aiSpend.calls} + 1`,
            updatedAt: new Date(),
          },
          setWhere: sql`${aiSpend.microUsd} + ${microUsd} <= ${caps.perUser}`,
        })
        .returning({ userId: aiSpend.userId });
      return rows.length === 1 ? "reserved" : "user_cap";
    },

    async settle(day, reservedMicroUsd, actualMicroUsd) {
      await exec
        .update(aiSpend)
        .set({
          microUsd: sql`greatest(0, ${aiSpend.microUsd} - ${reservedMicroUsd} + ${actualMicroUsd})`,
          updatedAt: new Date(),
        })
        .where(match(day));
    },

    spentMicroUsd: (day) => spentOn(exec, day),
  };
}
