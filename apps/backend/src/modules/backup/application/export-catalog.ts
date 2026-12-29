import type { CallerAppsReader } from "../../mini-apps/core/caller-apps";
import type { CallContext } from "../../shared/call-context";

export interface ExportRef {
  readonly app: string;
  readonly transfer: string;
}

/** The exports a member can run in a workspace. */
export interface ExportCatalog {
  list(ctx: CallContext): Promise<readonly ExportRef[]>;
}

/** Every export of each app the caller can open, then the host's own. */
export function createInstalledExportCatalog(
  callerApps: Pick<CallerAppsReader, "load">,
  hosted: readonly ExportRef[],
): ExportCatalog {
  return {
    async list(ctx) {
      const loaded = await callerApps.load(ctx);
      const fromApps = loaded.apps
        .filter((app) => app.accessible)
        .flatMap((app) =>
          (app.miniApp.manifest.dataTransfer?.exports ?? []).map((spec) => ({
            app: app.installation.app,
            transfer: spec.id,
          })),
        );
      return [...fromApps, ...hosted];
    },
  };
}
