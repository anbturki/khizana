import { DEFAULT_MINI_APP_ACCENT } from "@khizana/shared/host";
import type { CatalogEntry, Installation } from "@/features/apps/api";

export function list(data: unknown[]) {
  return { object: "list", data, hasMore: false, nextCursor: null };
}

export const FIXTURE_ENTRY: CatalogEntry = {
  app: "fixture",
  name: "Fixture",
  accent: DEFAULT_MINI_APP_ACCENT,
  shortName: "fixture",
  description: "A test app.",
  icon: "probe",
  version: "1.0.0",
  sensitivity: "normal",
  permissions: { required: ["search.write"], optional: ["references.read", "references.write"] },
  tools: [],
};

export function installationOf(
  app: string,
  name: string,
  overrides: Partial<Installation> = {},
): Installation {
  return {
    app,
    name,
    accent: DEFAULT_MINI_APP_ACCENT,
    status: "installed",
    audience: "all_members",
    activationPolicy: "default_on",
    settings: null,
    grantedPermissions: [],
    missingPermissions: [],
    installedVersion: "1.0.0",
    availableVersion: "1.0.0",
    memberChoice: null,
    accessible: true,
    shown: true,
    statusChangedAt: "2026-11-01T00:00:00.000Z",
    purgeAfter: null,
    ...overrides,
  };
}
