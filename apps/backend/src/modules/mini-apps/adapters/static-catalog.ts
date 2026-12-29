import type { ValidationIssue } from "@anbase/errors";
import {
  type HostPermission,
  type MiniAppFactory,
  type MiniAppInfrastructure,
  type ValidationOptions,
  validateCatalog,
} from "@khizana/host-sdk";
import type { MiniAppCatalog, RegisteredMiniApp } from "../core/catalog-port";

export class InvalidCatalogError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super(`the mini-app catalog is invalid: ${issues.map((issue) => issue.path).join(", ")}`);
    this.name = "InvalidCatalogError";
  }
}

/** Builds and validates every app once; an invalid catalog stops the host from starting. */
export function createStaticCatalog(
  factories: readonly MiniAppFactory<HostPermission, HostPermission>[],
  infrastructure: MiniAppInfrastructure,
  hostVersion: string,
  validation: ValidationOptions = {},
): MiniAppCatalog {
  const apps: RegisteredMiniApp[] = factories.map((factory) => factory(infrastructure));
  const issues = validateCatalog(apps, hostVersion, validation);
  if (issues.length) throw new InvalidCatalogError(issues);

  const byId = new Map(apps.map((app) => [app.manifest.id, app]));
  return {
    list: () => apps,
    get: (app) => byId.get(app) ?? null,
  };
}
