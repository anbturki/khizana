import {
  type HostPermission,
  type MiniAppFactory,
  type MiniAppManifest,
  REF_CONTRACT_VERSION,
} from "@khizana/host-sdk";
import { z } from "zod";
import { createHistoryOperations } from "./history";
import { createLibraryOperations } from "./library";
import { GYM_EVENTS, WORKOUT_REMINDER } from "./model";
import { createPlanOperations } from "./plans";
import { createTransferOperations } from "./transfer";
import { createWorkoutOperations } from "./workouts";

export * from "./model";
export * from "./spec";
export * from "./transfer-spec";

export const GYM_APP_ID = "gym";

export const gymManifest: MiniAppManifest<HostPermission, HostPermission> = {
  id: GYM_APP_ID,
  name: "Gym",
  shortName: "Gym",
  description:
    "Plan a repeating training week, see today's workout, log your sets and look up how to do each exercise.",
  icon: "dumbbell",
  accent: "amber",
  version: "0.1.0",
  minHostVersion: "0.1.0",
  permissions: {
    required: ["records.write"],
    optional: ["reminders.write", "events.publish"],
  },
  sensitivity: "normal",
  settingsSchema: z.object({}),
  events: {
    publishes: [GYM_EVENTS.sessionCompleted, GYM_EVENTS.planActivated],
    subscribes: [],
  },
  reminders: [{ key: WORKOUT_REMINDER, label: "Workout", defaultTimeOfDay: "18:00" }],
  dataTransfer: {
    imports: [
      { id: "machines", label: "Machines", operation: "import_machines" },
      { id: "exercises", label: "Exercises", operation: "import_exercises" },
      { id: "plans", label: "Plans", operation: "import_plans" },
    ],
    exports: [
      { id: "machines", label: "Machines", operation: "export_machines" },
      { id: "exercises", label: "Exercises", operation: "export_exercises" },
      { id: "plans", label: "Plans", operation: "export_plans" },
    ],
  },
  ui: { navLabel: "Gym" },
  mcp: { toolsPrefix: "gym" },
  references: {
    contractVersion: REF_CONTRACT_VERSION,
    resourceKinds: [],
    linkKinds: [],
    capabilities: [],
    iconKeys: [],
  },
};

export const gymApp: MiniAppFactory<HostPermission, HostPermission> = (infra) => ({
  manifest: gymManifest,
  operations: [
    ...createLibraryOperations(),
    ...createPlanOperations(),
    ...createWorkoutOperations(infra.clock),
    ...createHistoryOperations(),
    ...createTransferOperations(),
  ],
  resolver: null,
  embedder: null,
});
