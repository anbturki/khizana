import { type HostDbExecutor, reviewLog } from "@khizana/db/host";
import { organization, user } from "@khizana/db/schemas";
import { and, eq } from "drizzle-orm";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describeReviewStoreContract } from "../testing/review-store.contract";
import { createDrizzleReviews } from "./drizzle-reviews";

async function insertUser(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(user).values({ id, name: "review probe", email: `${id}@example.test` });
  return id;
}

async function insertWorkspace(exec: HostDbExecutor): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(organization).values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
  return id;
}

describeReviewStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      reviews: createDrizzleReviews(exec),
      members: async () => ({
        workspaceId: await insertWorkspace(exec),
        alice: await insertUser(exec),
        bob: await insertUser(exec),
      }),
      logCount: async (card) => {
        const rows = await exec
          .select({ id: reviewLog.id })
          .from(reviewLog)
          .where(
            and(
              eq(reviewLog.workspaceId, card.workspaceId),
              eq(reviewLog.userId, card.userId),
              eq(reviewLog.itemId, card.itemId),
            ),
          );
        return rows.length;
      },
    }),
  ),
);
