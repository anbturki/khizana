import { createMemoryWidgets } from "./memory-widgets";
import { describeWidgetStoreContract } from "./widget-store.contract";

describeWidgetStoreContract("memory", async (work) => {
  await work({
    widgets: createMemoryWidgets(),
    workspace: async () => crypto.randomUUID(),
    member: async () => crypto.randomUUID(),
  });
});
