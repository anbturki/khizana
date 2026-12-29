import {
  type HostPermission,
  type ManifestDataTransfer,
  type ManifestReminder,
  type ManifestRubric,
  type MiniAppAccent,
  type MiniAppFactory,
  type MiniAppManifest,
  REF_CONTRACT_VERSION,
} from "@khizana/host-sdk";
import { createFixtureJobs, createFixtureSubscribers } from "./jobs";
import { createFixtureOperations } from "./operations";
import { createProbeEmbedder, createProbeResolver, probePathPattern } from "./resolver";
import {
  FIXTURE_FILE_TYPES,
  fixtureSettingsSchema,
  PROBE_KIND,
  pingHostSpec,
  probeEventName,
} from "./spec";

export { FIXTURE_AUDIT_VERBS } from "./probe";
export { probeHref } from "./resolver";
export * from "./spec";

export interface FixtureOptions {
  readonly id?: string;
  readonly toolsPrefix?: string;
  readonly required?: readonly HostPermission[];
  readonly optional?: readonly HostPermission[];
  readonly version?: string;
  readonly reminders?: readonly ManifestReminder[];
  readonly rubrics?: readonly ManifestRubric[];
  readonly dataTransfer?: ManifestDataTransfer;
  /** Telegram commands are unique across the catalog, so a second instance needs its own. */
  readonly pingCommand?: string;
}

export const FIXTURE_DEFAULTS = {
  id: "fixture",
  version: "1.0.0",
  minHostVersion: "0.1.0",
  accent: "indigo",
  pingCommand: pingHostSpec.telegram.command,
  required: ["references.read"],
  optional: [
    "search.write",
    "references.write",
    "files.read",
    "files.write",
    "notify.send",
    "scheduler.write",
    "events.publish",
  ],
} as const satisfies {
  id: string;
  version: string;
  minHostVersion: string;
  accent: MiniAppAccent;
  pingCommand: string;
  required: readonly HostPermission[];
  optional: readonly HostPermission[];
};

function defaultToolsPrefix(id: string): string {
  return id.replaceAll("-", "");
}

export function createFixtureManifest(
  options: FixtureOptions = {},
): MiniAppManifest<HostPermission, HostPermission> {
  const id = options.id ?? FIXTURE_DEFAULTS.id;
  const probes = `${id}/${PROBE_KIND}` as const;
  return {
    id,
    name: `Fixture ${id}`,
    shortName: id,
    description: "A content-free app the host tests run against.",
    icon: PROBE_KIND,
    accent: FIXTURE_DEFAULTS.accent,
    version: options.version ?? FIXTURE_DEFAULTS.version,
    minHostVersion: FIXTURE_DEFAULTS.minHostVersion,
    permissions: {
      required: options.required ?? FIXTURE_DEFAULTS.required,
      optional: options.optional ?? FIXTURE_DEFAULTS.optional,
    },
    sensitivity: "normal",
    settingsSchema: fixtureSettingsSchema,
    events: { publishes: [probeEventName(id)], subscribes: [probeEventName(id)] },
    files: { accept: FIXTURE_FILE_TYPES },
    reminders: options.reminders,
    rubrics: options.rubrics,
    dataTransfer: options.dataTransfer,
    ui: { navLabel: id },
    mcp: { toolsPrefix: options.toolsPrefix ?? defaultToolsPrefix(id) },
    references: {
      contractVersion: REF_CONTRACT_VERSION,
      resourceKinds: [
        {
          kind: PROBE_KIND,
          label: "Probe",
          renderModes: ["link", "inline", "card", "embed"],
          pathPatterns: [probePathPattern(id)],
          searchable: true,
        },
      ],
      linkKinds: [
        {
          name: `${id}.pairs`,
          label: "Pairs with",
          inverseLabel: "Paired with",
          symmetric: true,
          acyclic: false,
          maxOutgoing: null,
          from: [probes],
          to: [probes],
        },
      ],
      capabilities: ["match", "embed"],
      iconKeys: [PROBE_KIND],
    },
  };
}

export function createFixtureMiniApp(
  options: FixtureOptions = {},
): MiniAppFactory<HostPermission, HostPermission> {
  const manifest = createFixtureManifest(options);
  return (infra) => ({
    manifest,
    operations: createFixtureOperations({
      appId: manifest.id,
      pingCommand: options.pingCommand ?? FIXTURE_DEFAULTS.pingCommand,
      clock: infra.clock,
    }),
    resolver: createProbeResolver(manifest.id),
    embedder: createProbeEmbedder(manifest.id),
    jobs: createFixtureJobs(),
    subscribers: createFixtureSubscribers(manifest.id),
  });
}

export const fixtureMiniApp = createFixtureMiniApp();
