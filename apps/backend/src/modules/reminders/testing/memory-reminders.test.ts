import { createMemoryReminders } from "./memory-reminders";
import { describeReminderStoreContract } from "./reminder-store.contract";

describeReminderStoreContract("memory", async (work) => {
  await work({
    reminders: createMemoryReminders(),
    async members() {
      return {
        workspaceId: crypto.randomUUID(),
        alice: crypto.randomUUID(),
        bob: crypto.randomUUID(),
      };
    },
  });
});
