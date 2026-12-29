import { describeImportRunStoreContract } from "./import-run-store.contract";
import { createMemoryImportRuns } from "./memory-import-runs";

describeImportRunStoreContract("memory", async (work) => {
  await work({
    runs: createMemoryImportRuns(),
    async context() {
      return { workspaceId: crypto.randomUUID(), userId: crypto.randomUUID() };
    },
  });
});
