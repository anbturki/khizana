import { type KeysetDirection, keysetOrderBy, keysetSeek } from "@anbase/db";
import { type HostDbExecutor, miniAppInstallation } from "@khizana/db/host";
import { organization } from "@khizana/db/schemas";
import type { InstallationStatus } from "@khizana/shared/host";
import { and, eq, getTableColumns, inArray } from "drizzle-orm";
import type { InstalledAppsPort } from "../core/installed-apps";
import { toScanPage } from "../core/job-store";

const INSTALLED = "installed" satisfies InstallationStatus;
const SCAN_ORDER: KeysetDirection = "asc";

export function createDrizzleInstalledApps(exec: HostDbExecutor): InstalledAppsPort {
  return {
    async listInstalled(apps, query) {
      if (!apps.length) return { items: [], next: null };
      const after = query.after
        ? keysetSeek(
            miniAppInstallation.workspaceId,
            miniAppInstallation.app,
            query.after,
            SCAN_ORDER,
          )
        : undefined;
      const rows = await exec
        .select(getTableColumns(miniAppInstallation))
        .from(miniAppInstallation)
        .innerJoin(organization, eq(organization.id, miniAppInstallation.workspaceId))
        .where(
          and(
            eq(miniAppInstallation.status, INSTALLED),
            inArray(miniAppInstallation.app, [...apps]),
            after,
          ),
        )
        .orderBy(
          ...keysetOrderBy(miniAppInstallation.workspaceId, miniAppInstallation.app, SCAN_ORDER),
        )
        .limit(query.limit);
      return toScanPage(rows, query.limit, (row) => ({ sortValue: row.workspaceId, id: row.app }));
    },
  };
}
