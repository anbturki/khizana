import { createKeysetCursorCodec } from "@anbase/db";
import { describeNotificationStoreContract } from "../core/notification-store.contract";
import { createMemoryNotificationStore } from "./memory-notifications";
import { testCursorKey } from "./test-keys";

const cursors = createKeysetCursorCodec(testCursorKey());

describeNotificationStoreContract("memory", async (work) => {
  const store = createMemoryNotificationStore(cursors);
  await work({
    inbox: store.inbox,
    settings: store.settings,
    decodeCursor: (raw) => cursors.decode(raw, String),
    seed: async () => ({
      a: crypto.randomUUID(),
      b: crypto.randomUUID(),
      alice: crypto.randomUUID(),
      bob: crypto.randomUUID(),
    }),
  });
});
