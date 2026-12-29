import { describe, expect, test } from "bun:test";
import type { SpendRepository } from "../application/spend-store";

export interface SpendStoreHarness {
  readonly spend: SpendRepository;
  users(): Promise<{ readonly alice: string; readonly bob: string }>;
}

export type WithSpendStore = (work: (harness: SpendStoreHarness) => Promise<void>) => Promise<void>;

const DAY = "2026-11-08";
const CAPS = { perUser: 10_000, global: 1_000_000 };

export function describeSpendStoreContract(name: string, withStore: WithSpendStore) {
  describe(`${name} spend store contract`, () => {
    test("a reservation counts toward the day, and settling replaces it with the real cost", async () => {
      await withStore(async ({ spend, users }) => {
        const { alice } = await users();
        const day = { userId: alice, day: DAY };
        expect(await spend.spentMicroUsd(day)).toBe(0);
        expect(await spend.tryReserve(day, 6_000, CAPS)).toBe("reserved");
        expect(await spend.spentMicroUsd(day)).toBe(6_000);
        await spend.settle(day, 6_000, 1_500);
        expect(await spend.spentMicroUsd(day)).toBe(1_500);
      });
    });

    test("a reservation over the person's cap is refused and changes nothing", async () => {
      await withStore(async ({ spend, users }) => {
        const { alice } = await users();
        const day = { userId: alice, day: DAY };
        expect(await spend.tryReserve(day, 7_000, CAPS)).toBe("reserved");
        expect(await spend.tryReserve(day, 4_000, CAPS)).toBe("user_cap");
        expect(await spend.spentMicroUsd(day)).toBe(7_000);
        expect(await spend.tryReserve({ userId: alice, day: "2026-11-09" }, 20_000, CAPS)).toBe(
          "user_cap",
        );
      });
    });

    test("concurrent reservations cannot together pass the person's cap", async () => {
      await withStore(async ({ spend, users }) => {
        const { alice } = await users();
        const day = { userId: alice, day: DAY };
        const outcomes = await Promise.all(
          Array.from({ length: 5 }, () => spend.tryReserve(day, 4_000, CAPS)),
        );
        expect(outcomes.filter((outcome) => outcome === "reserved")).toHaveLength(2);
        expect(await spend.spentMicroUsd(day)).toBe(8_000);
      });
    });

    test("the deployment cap counts every person's spend that day", async () => {
      await withStore(async ({ spend, users }) => {
        const { alice, bob } = await users();
        const caps = { perUser: 10_000, global: 9_000 };
        expect(await spend.tryReserve({ userId: alice, day: DAY }, 6_000, caps)).toBe("reserved");
        expect(await spend.tryReserve({ userId: bob, day: DAY }, 4_000, caps)).toBe("global_cap");
        expect(await spend.tryReserve({ userId: bob, day: "2026-11-09" }, 4_000, caps)).toBe(
          "reserved",
        );
      });
    });

    test("settling never takes the day below zero, and people are counted apart", async () => {
      await withStore(async ({ spend, users }) => {
        const { alice, bob } = await users();
        await spend.tryReserve({ userId: alice, day: DAY }, 1_000, CAPS);
        await spend.settle({ userId: alice, day: DAY }, 5_000, 0);
        expect(await spend.spentMicroUsd({ userId: alice, day: DAY })).toBe(0);
        expect(await spend.spentMicroUsd({ userId: bob, day: DAY })).toBe(0);
      });
    });
  });
}
