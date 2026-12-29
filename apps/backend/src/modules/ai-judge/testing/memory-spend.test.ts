import { createMemorySpend } from "./memory-spend";
import { describeSpendStoreContract } from "./spend-store.contract";

describeSpendStoreContract("memory", async (work) => {
  await work({
    spend: createMemorySpend(),
    async users() {
      return { alice: crypto.randomUUID(), bob: crypto.randomUUID() };
    },
  });
});
