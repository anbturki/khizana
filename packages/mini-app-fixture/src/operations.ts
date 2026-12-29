import {
  bindOperation,
  type ContentLinkKind,
  type HostPermission,
  type Operation,
  PermissionNotGrantedError,
  parseRef,
  type ResourceRef,
  type SearchLanguage,
  type TargetState,
} from "@khizana/host-sdk";
import { createPortOperations } from "./port-operations";
import { FIXTURE_AUDIT_VERBS, ownProbe } from "./probe";
import {
  fixtureSettingsSchema,
  forgetProbeSpec,
  indexProbeSpec,
  mentionProbesSpec,
  PROBE_KIND,
  pingHostSpec,
} from "./spec";

export type FixtureOperation = Operation<never, HostPermission>;

const PERMISSION = {
  searchWrite: "search.write",
  referencesWrite: "references.write",
} as const satisfies Record<string, HostPermission>;
const MENTION_KIND: ContentLinkKind = "mentions";
const DELETED_STATE: TargetState = "deleted";
const PROBE_LANGUAGE: SearchLanguage = "simple";

function isRef(ref: ResourceRef | null): ref is ResourceRef {
  return ref !== null;
}

function pingHost(command: string): FixtureOperation {
  const spec = { ...pingHostSpec, telegram: { ...pingHostSpec.telegram, command } };
  return bindOperation(spec, {
    async handle(ctx) {
      const { greeting } = fixtureSettingsSchema.parse(ctx.settings);
      return { pong: true as const, greeting };
    },
    parseTelegram: () => ({}),
    formatTelegram: (output) => `pong, ${output.greeting}`,
  });
}

function indexProbe(appId: string, clock: () => Date): FixtureOperation {
  return bindOperation(indexProbeSpec, {
    async handle(ctx, input) {
      const search = ctx.ports[PERMISSION.searchWrite];
      if (search === undefined) return { indexed: false, probeId: input.probeId };
      const target = ownProbe(input.probeId);
      await search.upsert({
        ...target,
        title: input.title,
        body: input.body,
        tags: [],
        language: PROBE_LANGUAGE,
        updatedAt: clock(),
      });
      await ctx.audit.record({ verb: FIXTURE_AUDIT_VERBS.indexed, target });
      return { indexed: true, probeId: input.probeId };
    },
    refsOf: (output) => [{ app: appId, kind: PROBE_KIND, id: output.probeId }],
  });
}

function mentionProbes(): FixtureOperation {
  return bindOperation(mentionProbesSpec, {
    async handle(ctx, input) {
      const references = ctx.ports[PERMISSION.referencesWrite];
      if (references === undefined) throw new PermissionNotGrantedError(PERMISSION.referencesWrite);
      const targets = input.targets.map(parseRef).filter(isRef);
      const entries = targets.map((to) => ({ to, kind: MENTION_KIND }));
      const diff = await references.syncMentions(ownProbe(input.probeId), entries);
      return { added: diff.added.length, removed: diff.removed.length };
    },
  });
}

function forgetProbe(): FixtureOperation {
  return bindOperation(forgetProbeSpec, {
    async handle(ctx, input) {
      const target = ownProbe(input.probeId);
      const references = ctx.ports[PERMISSION.referencesWrite];
      const search = ctx.ports[PERMISSION.searchWrite];
      const tombstoned =
        references === undefined ? 0 : await references.tombstone(target, DELETED_STATE);
      if (search !== undefined) await search.remove(target);
      await ctx.audit.record({ verb: FIXTURE_AUDIT_VERBS.forgotten, target });
      return { tombstoned, unindexed: search !== undefined };
    },
  });
}

export interface FixtureOperationOptions {
  readonly appId: string;
  readonly pingCommand: string;
  readonly clock: () => Date;
}

export function createFixtureOperations(
  options: FixtureOperationOptions,
): readonly FixtureOperation[] {
  return [
    pingHost(options.pingCommand),
    indexProbe(options.appId, options.clock),
    mentionProbes(),
    forgetProbe(),
    ...createPortOperations(options.appId),
  ];
}
