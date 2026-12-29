import type { EffectiveStatus } from "@khizana/shared/host";
import type { MiniAppCatalog } from "../../mini-apps/core/catalog-port";
import { effectiveStatus } from "../../mini-apps/core/grant";
import type { InstallationRepository } from "../../mini-apps/core/repositories";
import type { NotifyingApps } from "../core/recipient-directory";

const INSTALLED = "installed" satisfies EffectiveStatus;

export interface InstallationNotifyingAppsDeps {
  readonly catalog: MiniAppCatalog;
  readonly installations: Pick<InstallationRepository, "find">;
}

/** An app is usable when it is in the catalog, installed, and its grant covers what it requires. */
export function createInstallationNotifyingApps(
  deps: InstallationNotifyingAppsDeps,
): NotifyingApps {
  return {
    async find(workspaceId, app) {
      const miniApp = deps.catalog.get(app);
      if (miniApp === null) return null;
      const installation = await deps.installations.find(workspaceId, app);
      if (installation === null) return null;
      const status = effectiveStatus(installation, miniApp.manifest.permissions.required);
      if (status !== INSTALLED) return null;
      return { name: miniApp.manifest.name, audience: installation.audience };
    },
  };
}
