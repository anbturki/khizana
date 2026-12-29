import { isUniqueViolation } from "@anbase/db";
import { ConflictError, NotFoundError } from "@anbase/errors";
import { type HostDbExecutor, miniAppInstallation } from "@khizana/db/host";
import type { InstallationStatus } from "@khizana/shared/host";
import { and, asc, eq, lte } from "drizzle-orm";
import type { InstallationRepository } from "../core/repositories";

const PURGE_PENDING = "purge_pending" satisfies InstallationStatus;

function installationKey(workspaceId: string, app: string) {
  return and(eq(miniAppInstallation.workspaceId, workspaceId), eq(miniAppInstallation.app, app));
}

export function createDrizzleInstallationRepository(exec: HostDbExecutor): InstallationRepository {
  return {
    async find(workspaceId, app) {
      const [row] = await exec
        .select()
        .from(miniAppInstallation)
        .where(installationKey(workspaceId, app));
      return row ?? null;
    },

    listByWorkspace(workspaceId) {
      return exec
        .select()
        .from(miniAppInstallation)
        .where(eq(miniAppInstallation.workspaceId, workspaceId))
        .orderBy(asc(miniAppInstallation.app));
    },

    async insert(row) {
      try {
        const [inserted] = await exec
          .insert(miniAppInstallation)
          .values({ ...row, grantedPermissions: [...row.grantedPermissions] })
          .returning();
        if (!inserted) throw new Error("installation insert returned no row");
        return inserted;
      } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictError();
        throw error;
      }
    },

    async update(workspaceId, app, patch) {
      const [updated] = await exec
        .update(miniAppInstallation)
        .set({ ...patch, grantedPermissions: patch.grantedPermissions?.slice() })
        .where(installationKey(workspaceId, app))
        .returning();
      if (!updated) throw new NotFoundError();
      return updated;
    },

    listPurgeDue(now, limit) {
      return exec
        .select()
        .from(miniAppInstallation)
        .where(
          and(
            eq(miniAppInstallation.status, PURGE_PENDING),
            lte(miniAppInstallation.purgeAfter, now),
          ),
        )
        .orderBy(asc(miniAppInstallation.purgeAfter), asc(miniAppInstallation.id))
        .limit(limit);
    },
  };
}
