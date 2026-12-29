import { createMemoryReviews } from "./memory-reviews";
import { describeReviewStoreContract } from "./review-store.contract";

describeReviewStoreContract("memory", async (work) => {
  const reviews = createMemoryReviews();
  await work({
    reviews,
    async members() {
      return {
        workspaceId: crypto.randomUUID(),
        alice: crypto.randomUUID(),
        bob: crypto.randomUUID(),
      };
    },
    async logCount(card) {
      return reviews.logsFor(card).length;
    },
  });
});
