import { createMemoryRecords } from "./memory-records";
import { describeRecordStoreContract } from "./record-store.contract";

describeRecordStoreContract("memory", async (work) => {
  await work({
    records: createMemoryRecords(),
    async members() {
      return {
        workspaceA: crypto.randomUUID(),
        workspaceB: crypto.randomUUID(),
        alice: crypto.randomUUID(),
        bob: crypto.randomUUID(),
      };
    },
  });
});
