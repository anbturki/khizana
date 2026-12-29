import { createMemoryTelegramLinks } from "./memory-telegram-links";
import { describeTelegramLinkStoreContract } from "./telegram-link-store.contract";

describeTelegramLinkStoreContract("memory", async (work) => {
  const store = createMemoryTelegramLinks();
  await work({
    links: store.links,
    linkedChats: store.linkedChats,
    users: async () => ({ alice: crypto.randomUUID(), bob: crypto.randomUUID() }),
  });
});
