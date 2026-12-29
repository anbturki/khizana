import {
  type HostPermission,
  type MiniAppFactory,
  type MiniAppManifest,
  PAGE_RESOURCE_KIND,
  PLATFORM_APP,
  REF_CONTRACT_VERSION,
  WIDGET_SHAPE,
  WIDGET_SIZE,
} from "@khizana/host-sdk";
import { WORK_RESOURCE_KIND, WORK_RESOURCE_KINDS } from "@khizana/shared/work";
import {
  BODY_LINK_KIND,
  WORK_APP_ID,
  WORK_EVENTS,
  WORK_PERMISSION,
  workSettingsSchema,
} from "./model";
import { createPlanningOperations } from "./planning";
import { createWorkResolver } from "./resolver";
import { myTasksSpec } from "./spec-tasks";
import { createStructureOperations } from "./structure";
import { createReadOperations } from "./task-reads";
import { createTaskOperations } from "./task-writes";
import { createTransferOperations } from "./transfer";
import { exportWorkSpec, importWorkSpec } from "./transfer-spec";

export type { TaskFacts, TaskQueryEngine } from "./filter/engine";
export * from "./model";
export * from "./spec-structure";
export * from "./spec-tasks";
export * from "./transfer-spec";

const TRANSFER_ID = "work";

export const workManifest: MiniAppManifest<HostPermission, HostPermission> = {
  id: WORK_APP_ID,
  name: "Work",
  shortName: "Work",
  description:
    "Track your work and your agents' work across projects: capture, triage, plan and finish tasks.",
  icon: "briefcase",
  accent: "indigo",
  version: "0.1.0",
  minHostVersion: "0.1.0",
  permissions: {
    required: [WORK_PERMISSION.records],
    optional: [
      WORK_PERMISSION.search,
      WORK_PERMISSION.referencesRead,
      WORK_PERMISSION.referencesWrite,
      WORK_PERMISSION.events,
      WORK_PERMISSION.spacesWrite,
    ],
  },
  sensitivity: "normal",
  settingsSchema: workSettingsSchema,
  events: {
    publishes: Object.values(WORK_EVENTS),
    subscribes: [],
  },
  dataTransfer: {
    imports: [{ id: TRANSFER_ID, label: "Work", operation: importWorkSpec.id }],
    exports: [{ id: TRANSFER_ID, label: "Work", operation: exportWorkSpec.id }],
  },
  widgets: [
    {
      key: myTasksSpec.id,
      title: "My tasks",
      shape: WIDGET_SHAPE.list,
      sizes: [WIDGET_SIZE.medium, WIDGET_SIZE.large],
      operation: myTasksSpec.id,
      field: "items",
    },
  ],
  ui: { navLabel: "Work" },
  mcp: { toolsPrefix: WORK_APP_ID },
  references: {
    contractVersion: REF_CONTRACT_VERSION,
    resourceKinds: [
      {
        kind: WORK_RESOURCE_KIND.task,
        label: "Task",
        renderModes: ["link", "card"],
        pathPatterns: [],
        searchable: true,
      },
      {
        kind: WORK_RESOURCE_KIND.milestone,
        label: "Milestone",
        renderModes: ["link", "card"],
        pathPatterns: [],
        searchable: false,
      },
      {
        kind: WORK_RESOURCE_KIND.project,
        label: "Project",
        renderModes: ["link", "card"],
        pathPatterns: [],
        searchable: false,
      },
    ],
    linkKinds: [
      {
        name: BODY_LINK_KIND,
        label: "Description",
        inverseLabel: "Description of",
        symmetric: false,
        acyclic: false,
        maxOutgoing: 1,
        from: [`${WORK_APP_ID}/${WORK_RESOURCE_KIND.task}`],
        to: [`${PLATFORM_APP}/${PAGE_RESOURCE_KIND}`],
      },
    ],
    capabilities: [],
    iconKeys: [...WORK_RESOURCE_KINDS],
  },
};

export const workApp: MiniAppFactory<HostPermission, HostPermission> = (infra) => ({
  manifest: workManifest,
  operations: [
    ...createStructureOperations(infra.clock),
    ...createPlanningOperations(infra.clock),
    ...createTaskOperations(infra.clock),
    ...createReadOperations(),
    ...createTransferOperations(infra.clock),
  ],
  resolver: createWorkResolver(WORK_APP_ID),
  embedder: null,
});
