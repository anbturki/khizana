import type {
  AppLinkKind,
  HostPermission,
  MiniAppAccent,
  MiniAppSensitivity,
  MiniAppSettings,
  REF_CONTRACT_VERSION,
  RenderMode,
  ResolverCapability,
  WidgetShape,
  WidgetSize,
} from "@khizana/shared/host";
import type { z } from "zod";

export interface ManifestPermissions<R extends HostPermission, P extends HostPermission> {
  readonly required: readonly R[];
  readonly optional: readonly P[];
}

export interface ResourceKindDefinition {
  readonly kind: string;
  readonly label: string;
  readonly renderModes: readonly RenderMode[];
  /** Regular expression sources matched against pasted host URLs. */
  readonly pathPatterns: readonly string[];
  readonly searchable: boolean;
}

/** `<app>/<kind>`, or `<app>/*` for every kind of that app. */
export type KindSelector = `${string}/${string}`;

export interface AppLinkKindDefinition {
  readonly name: AppLinkKind;
  readonly label: string;
  readonly inverseLabel: string;
  readonly symmetric: boolean;
  readonly acyclic: boolean;
  readonly maxOutgoing: number | null;
  readonly from: readonly KindSelector[];
  readonly to: readonly KindSelector[];
}

export interface ReferenceManifest {
  readonly contractVersion: typeof REF_CONTRACT_VERSION;
  readonly resourceKinds: readonly ResourceKindDefinition[];
  readonly linkKinds: readonly AppLinkKindDefinition[];
  readonly capabilities: readonly ResolverCapability[];
  /** The only values a card's `iconKey` may take. */
  readonly iconKeys: readonly string[];
}

export interface ManifestEvents {
  readonly publishes: readonly string[];
  readonly subscribes: readonly string[];
}

/** A reminder the member can switch on; the host stores their choice and fires it. */
export interface ManifestReminder {
  /** Lowercase words joined by underscores; never renamed once published. */
  readonly key: string;
  readonly label: string;
  /** 24-hour `HH:MM`, read in the member's time zone. */
  readonly defaultTimeOfDay: string;
}

export interface ManifestRubricCriterion {
  /** Lowercase words joined by underscores; never renamed once published. */
  readonly id: string;
  /** What a hit looks like, in the app's words. */
  readonly description: string;
}

/** What the model is asked to judge; the host never reads the app's domain words. */
export interface ManifestRubric {
  readonly id: string;
  readonly instructions: string;
  readonly criteria: readonly ManifestRubricCriterion[];
}

/** Names one of the app's own operations as the way data goes in or comes out. */
export interface ManifestTransfer {
  readonly id: string;
  readonly label: string;
  /** An operation id of this app: write access for an import, read access for an export. */
  readonly operation: string;
}

export interface ManifestDataTransfer {
  /** The operation takes `{ items: unknown[] }` and answers `{ created, updated, unchanged }`; it must be all or nothing. */
  readonly imports: readonly ManifestTransfer[];
  /** The operation answers `{ items: unknown[] }`. */
  readonly exports: readonly ManifestTransfer[];
}

/** A card the app offers for the member's home; the host renders the shape, never app markup. */
export interface ManifestWidget {
  /** Lowercase words joined by underscores; never renamed once published. */
  readonly key: string;
  readonly title: string;
  readonly shape: WidgetShape;
  readonly sizes: readonly WidgetSize[];
  /** A read operation of this app whose input accepts `{}`; it runs as the member. */
  readonly operation: string;
  /** The output property that holds the shape's data; the whole output when absent. */
  readonly field?: string;
}

export interface ManifestFiles {
  /** Exact types such as `image/png`, or a whole top-level type such as `image/*`. */
  readonly accept: readonly string[];
}

export interface MiniAppManifest<R extends HostPermission, P extends HostPermission> {
  /** Never renamed once published. */
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly icon: string;
  /** Defaults to `DEFAULT_MINI_APP_ACCENT`. */
  readonly accent?: MiniAppAccent;
  readonly version: string;
  readonly minHostVersion: string;
  readonly permissions: ManifestPermissions<R, P>;
  readonly sensitivity: MiniAppSensitivity;
  readonly settingsSchema: z.ZodType<MiniAppSettings>;
  readonly events: ManifestEvents;
  /** Required with permission `files.read` or `files.write`. */
  readonly files?: ManifestFiles;
  readonly reminders?: readonly ManifestReminder[];
  readonly rubrics?: readonly ManifestRubric[];
  readonly dataTransfer?: ManifestDataTransfer;
  readonly widgets?: readonly ManifestWidget[];
  readonly ui: { readonly navLabel: string };
  readonly mcp: { readonly toolsPrefix: string };
  readonly references: ReferenceManifest;
}
