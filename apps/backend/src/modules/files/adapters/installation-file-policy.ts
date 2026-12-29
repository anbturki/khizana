import type { EffectiveStatus, HostPermission } from "@khizana/shared/host";
import type { MiniAppCatalog } from "../../mini-apps/core/catalog-port";
import { effectiveStatus } from "../../mini-apps/core/grant";
import type { InstallationRepository } from "../../mini-apps/core/repositories";
import type { FileAppPolicy } from "../core/file-repository";

const INSTALLED = "installed" satisfies EffectiveStatus;
const FILES_WRITE = "files.write" satisfies HostPermission;

export interface InstallationFilePolicyDeps {
  readonly catalog: MiniAppCatalog;
  readonly installations: Pick<InstallationRepository, "find">;
}

/** The catalog's accept list, for an app installed in the workspace with `files.write` granted. */
export function createInstallationFilePolicy(deps: InstallationFilePolicyDeps): FileAppPolicy {
  return {
    async acceptedTypes(workspaceId, app) {
      const miniApp = deps.catalog.get(app);
      if (miniApp === null) return null;
      const installation = await deps.installations.find(workspaceId, app);
      if (installation === null) return null;
      const status = effectiveStatus(installation, miniApp.manifest.permissions.required);
      const canWrite = installation.grantedPermissions.includes(FILES_WRITE);
      if (status !== INSTALLED || !canWrite) return null;
      return miniApp.manifest.files?.accept ?? null;
    },
  };
}
