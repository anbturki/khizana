import type { Installation } from "../../mini-apps/core/repositories";
import type { ScanPage, ScanQuery } from "./job-store";

/** The one read that crosses workspaces: the tick keeps every installation's recurring jobs. */
export interface InstalledAppsPort {
  /** Installations with status `installed` of the given apps, in every workspace, by workspace then app. */
  listInstalled(apps: readonly string[], query: ScanQuery): Promise<ScanPage<Installation>>;
}
