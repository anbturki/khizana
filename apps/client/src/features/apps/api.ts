import type {
  ActivationPolicy,
  HostPermission,
  MemberChoice,
  MiniAppAudience,
} from "@khizana/shared/host";
import type { DataOf } from "@/lib/contract-fetch";
import { hostApi } from "@/lib/host-api";

export interface InstallInput {
  readonly app: string;
  readonly audience: MiniAppAudience;
  readonly activationPolicy: ActivationPolicy;
  readonly grant: readonly HostPermission[];
}

function installation(workspaceId: string, appId: string) {
  return hostApi.api.workspaces({ workspaceId }).installations({ appId });
}

export const appsApi = {
  catalog: () => hostApi.api.apps.get(),

  installations: (workspaceId: string) =>
    hostApi.api.workspaces({ workspaceId }).installations.get(),

  install: (workspaceId: string, { app, audience, activationPolicy, grant }: InstallInput) =>
    installation(workspaceId, app).put({ audience, activationPolicy, grant: [...grant] }),

  enable: (workspaceId: string, app: string) => installation(workspaceId, app).enable.post(),

  disable: (workspaceId: string, app: string) => installation(workspaceId, app).disable.post(),

  grant: (workspaceId: string, app: string, permissions: readonly HostPermission[]) =>
    installation(workspaceId, app).grant.post({ permissions: [...permissions] }),

  revoke: (workspaceId: string, app: string, permissions: readonly HostPermission[]) =>
    installation(workspaceId, app).revoke.post({ permissions: [...permissions] }),

  uninstall: (workspaceId: string, app: string) => installation(workspaceId, app).delete(),

  deleteData: (workspaceId: string, app: string) =>
    installation(workspaceId, app).purge.post({ confirm: true }),

  keepData: (workspaceId: string, app: string) => installation(workspaceId, app).purge.delete(),

  setChoice: (workspaceId: string, app: string, choice: MemberChoice) =>
    installation(workspaceId, app).choice.put({ choice }),

  configure: (workspaceId: string, app: string, settings: Readonly<Record<string, unknown>>) =>
    installation(workspaceId, app).patch({ settings }),

  exportData: (workspaceId: string, app: string, transfer: string) =>
    hostApi.api.workspaces({ workspaceId }).data({ app }).exports({ transfer }).get(),

  importData: (workspaceId: string, app: string, transfer: string, file: unknown) =>
    hostApi.api.workspaces({ workspaceId }).data({ app }).imports({ transfer }).post(file),
};

export type Catalog = DataOf<typeof appsApi.catalog>;
export type CatalogEntry = Catalog["data"][number];
export type Installations = DataOf<typeof appsApi.installations>;
export type Installation = Installations["data"][number];
