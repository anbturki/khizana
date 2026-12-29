import type { HostPermission, MiniApp } from "@khizana/host-sdk";

export const MINI_APP_CATALOG_KINDS = ["static"] as const;
export type MiniAppCatalogKind = (typeof MINI_APP_CATALOG_KINDS)[number];

export type RegisteredMiniApp = MiniApp<HostPermission, HostPermission>;

export interface MiniAppCatalog {
  list(): readonly RegisteredMiniApp[];
  get(app: string): RegisteredMiniApp | null;
}
