import {
  type HostPermission,
  type MiniAppFactory,
  type MiniAppManifest,
  REF_CONTRACT_VERSION,
} from "@khizana/host-sdk";
import { z } from "zod";
import { DAILY_REMINDER, REPLY_RUBRIC } from "./model";
import { createPracticeOperations } from "./operations";

export { CAVEATS } from "./content/caveats";
export { FRAMEWORKS } from "./content/frameworks";
export { LANGUAGE_TOOLS } from "./content/language-tools";
export { MOVES } from "./content/moves";
export { PHASES } from "./content/phases";
export { SOURCES } from "./content/sources";
export { STARTER_CALLS } from "./content/starter-calls";
export * from "./model";
export * from "./spec";
export {
  diffWords,
  type ScoreTone,
  type SegmentResult,
  scoreTone,
  segmentResults,
  segmentStatus,
  toneLabel,
  verdictText,
  type WordDiff,
  type WordState,
  wordMatchPercent,
  words,
} from "./word-match";

export const PRACTICE_APP_ID = "client-call-practice";

export const practiceManifest: MiniAppManifest<HostPermission, HostPermission> = {
  id: PRACTICE_APP_ID,
  name: "Client Call Practice",
  shortName: "Call practice",
  description:
    "Practise the English of client calls every day: short replies, built up and tested from memory.",
  icon: "message-square",
  accent: "teal",
  version: "0.1.0",
  minHostVersion: "0.1.0",
  permissions: {
    required: ["records.write", "review.write"],
    optional: ["reminders.write", "ai.judge"],
  },
  sensitivity: "normal",
  settingsSchema: z.object({}),
  events: { publishes: [], subscribes: [] },
  reminders: [{ key: DAILY_REMINDER, label: "Daily practice", defaultTimeOfDay: "09:00" }],
  rubrics: [
    {
      id: REPLY_RUBRIC,
      instructions:
        "Judge whether the member's reply follows the expected structure of a client-call answer. Be brief and kind.",
      criteria: [
        { id: "covers_each_move", description: "Each expected move appears in the reply." },
        { id: "keeps_order", description: "The moves come in the expected order." },
        { id: "natural_register", description: "The wording sounds natural for a client call." },
      ],
    },
  ],
  dataTransfer: {
    imports: [{ id: "calls", label: "Calls", operation: "import_calls" }],
    exports: [{ id: "calls", label: "Calls", operation: "export_calls" }],
  },
  widgets: [
    {
      key: "replies_due",
      title: "Replies due",
      shape: "stat",
      sizes: ["s", "m"],
      operation: "get_progress",
      field: "dueNow",
    },
  ],
  ui: { navLabel: "Call practice" },
  mcp: { toolsPrefix: "callpractice" },
  references: {
    contractVersion: REF_CONTRACT_VERSION,
    resourceKinds: [],
    linkKinds: [],
    capabilities: [],
    iconKeys: [],
  },
};

export const clientCallPracticeApp: MiniAppFactory<HostPermission, HostPermission> = (infra) => ({
  manifest: practiceManifest,
  operations: createPracticeOperations(infra.clock),
  resolver: null,
  embedder: null,
});
