import { createMemoryPages } from "./memory-pages";
import { describePageStoreContract } from "./page-store.contract";

describePageStoreContract("memory", async (work) => {
  await work({
    pages: createMemoryPages(),
    workspace: async () => crypto.randomUUID(),
    member: async () => crypto.randomUUID(),
  });
});
