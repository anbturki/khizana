"use client";

import type { HostPermission, MemberChoice } from "@khizana/shared/host";
import { homeWidgetKeys } from "@/features/home/widget-keys";
import { useApiMutation, useApiQuery } from "@/lib/query";
import { appsApi, type Catalog, type Installations, type InstallInput } from "./api";
import { catalogKeys, installationKeys } from "./keys";

export { catalogKeys, installationKeys };

export function useCatalog() {
  return useApiQuery<Catalog>({ queryKey: catalogKeys.all, queryFn: appsApi.catalog });
}

export function useInstallations(workspaceId: string) {
  return useApiQuery<Installations>({
    queryKey: installationKeys.detail(workspaceId),
    queryFn: () => appsApi.installations(workspaceId),
  });
}

export function useInstallApp(workspaceId: string) {
  return useApiMutation<unknown, InstallInput>({
    mutationFn: (input) => appsApi.install(workspaceId, input),
    invalidateKeys: [installationKeys.detail(workspaceId), homeWidgetKeys.all],
  });
}

export interface PermissionChange {
  readonly app: string;
  readonly grant: readonly HostPermission[];
  readonly revoke: readonly HostPermission[];
}

// The api grants and revokes in separate calls, each needing at least one permission.
async function applyPermissionChange(workspaceId: string, change: PermissionChange) {
  if (change.grant.length) {
    const granted = await appsApi.grant(workspaceId, change.app, change.grant);
    if (granted.error !== null || !change.revoke.length) return granted;
  }
  return appsApi.revoke(workspaceId, change.app, change.revoke);
}

export function useChangePermissions(workspaceId: string) {
  return useApiMutation<unknown, PermissionChange>({
    mutationFn: (change) => applyPermissionChange(workspaceId, change),
    invalidateKeys: [installationKeys.detail(workspaceId), homeWidgetKeys.all],
  });
}

export interface ChoiceInput {
  readonly app: string;
  readonly choice: MemberChoice;
}

export function useSetMemberChoice(workspaceId: string) {
  return useApiMutation<unknown, ChoiceInput>({
    mutationFn: ({ app, choice }) => appsApi.setChoice(workspaceId, app, choice),
    invalidateKeys: [installationKeys.detail(workspaceId), homeWidgetKeys.all],
  });
}

export const LIFECYCLE_COMMANDS = ["enable", "disable", "uninstall"] as const;
export type LifecycleCommand = (typeof LIFECYCLE_COMMANDS)[number];

export interface LifecycleInput {
  readonly app: string;
  readonly command: LifecycleCommand;
}

export interface DeleteDataInput {
  readonly app: string;
  /** An installed app is uninstalled first; the api deletes only an uninstalled app's data. */
  readonly uninstallFirst: boolean;
}

async function uninstallAndDeleteData(workspaceId: string, input: DeleteDataInput) {
  if (input.uninstallFirst) {
    const removed = await appsApi.uninstall(workspaceId, input.app);
    if (removed.error !== null) return removed;
  }
  return appsApi.deleteData(workspaceId, input.app);
}

export function useDeleteAppData(workspaceId: string) {
  return useApiMutation<unknown, DeleteDataInput>({
    mutationFn: (input) => uninstallAndDeleteData(workspaceId, input),
    invalidateKeys: [installationKeys.detail(workspaceId), homeWidgetKeys.all],
  });
}

export function useKeepAppData(workspaceId: string) {
  return useApiMutation<unknown, string>({
    mutationFn: (app) => appsApi.keepData(workspaceId, app),
    invalidateKeys: [installationKeys.detail(workspaceId), homeWidgetKeys.all],
  });
}

export interface ConfigureInput {
  readonly app: string;
  readonly settings: Readonly<Record<string, unknown>>;
}

export function useConfigureApp(workspaceId: string) {
  return useApiMutation<unknown, ConfigureInput>({
    mutationFn: ({ app, settings }) => appsApi.configure(workspaceId, app, settings),
    invalidateKeys: [installationKeys.detail(workspaceId)],
  });
}

export interface ImportInput {
  readonly app: string;
  readonly transfer: string;
  readonly file: unknown;
}

export interface ImportOutcome {
  readonly created: number;
  readonly updated: number;
  readonly unchanged: number;
}

/** Every read of the app may change, so the caller names the keys to refresh. */
export function useImportData(
  workspaceId: string,
  invalidateKeys: readonly (readonly unknown[])[],
) {
  return useApiMutation<ImportOutcome, ImportInput>({
    mutationFn: ({ app, transfer, file }) => appsApi.importData(workspaceId, app, transfer, file),
    invalidateKeys: [...invalidateKeys],
  });
}

export function useAppLifecycle(workspaceId: string) {
  return useApiMutation<unknown, LifecycleInput>({
    mutationFn: ({ app, command }) => appsApi[command](workspaceId, app),
    invalidateKeys: [installationKeys.detail(workspaceId), homeWidgetKeys.all],
  });
}
