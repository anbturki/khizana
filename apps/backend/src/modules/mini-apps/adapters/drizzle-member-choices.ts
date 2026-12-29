import { hasSqlState } from "@anbase/db";
import { NotFoundError } from "@anbase/errors";
import { type HostDbExecutor, miniAppMemberChoice } from "@khizana/db/host";
import { and, eq } from "drizzle-orm";
import type { MemberChoiceRepository } from "../core/repositories";

const FOREIGN_KEY_VIOLATION = "23503";

export function createDrizzleMemberChoiceRepository(exec: HostDbExecutor): MemberChoiceRepository {
  return {
    async find(workspaceId, app, userId) {
      const [row] = await exec
        .select({ choice: miniAppMemberChoice.choice })
        .from(miniAppMemberChoice)
        .where(
          and(
            eq(miniAppMemberChoice.workspaceId, workspaceId),
            eq(miniAppMemberChoice.app, app),
            eq(miniAppMemberChoice.userId, userId),
          ),
        );
      return row?.choice ?? null;
    },

    async listForUser(workspaceId, userId) {
      const rows = await exec
        .select({ app: miniAppMemberChoice.app, choice: miniAppMemberChoice.choice })
        .from(miniAppMemberChoice)
        .where(
          and(
            eq(miniAppMemberChoice.workspaceId, workspaceId),
            eq(miniAppMemberChoice.userId, userId),
          ),
        );
      return new Map(rows.map((row) => [row.app, row.choice]));
    },

    async upsert(workspaceId, app, userId, choice) {
      try {
        await exec
          .insert(miniAppMemberChoice)
          .values({ workspaceId, app, userId, choice })
          .onConflictDoUpdate({
            target: [
              miniAppMemberChoice.workspaceId,
              miniAppMemberChoice.app,
              miniAppMemberChoice.userId,
            ],
            set: { choice },
          });
      } catch (error) {
        // The installation (workspace, app) or the user is missing: nothing the caller may touch.
        if (hasSqlState(error, FOREIGN_KEY_VIOLATION)) throw new NotFoundError();
        throw error;
      }
    },

    async removeAllForApp(workspaceId, app) {
      const removed = await exec
        .delete(miniAppMemberChoice)
        .where(
          and(eq(miniAppMemberChoice.workspaceId, workspaceId), eq(miniAppMemberChoice.app, app)),
        )
        .returning({ userId: miniAppMemberChoice.userId });
      return removed.length;
    },
  };
}
