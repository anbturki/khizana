import {
  RESOLVE_ACCESS,
  type ReferenceCard,
  type ReferenceEmbedder,
  type ReferenceResolver,
  type ResolveAccess,
  type ResolveResult,
  type ResourceRef,
} from "@khizana/host-sdk";
import { PROBE_KIND } from "./spec";

const GRANTED_PREFIX = "granted-";
const FORBIDDEN_PREFIX = "forbidden-";

export function probeHref(appId: string, probeId: string): `/${string}` {
  return `/apps/${appId}/probes/${encodeURIComponent(probeId)}`;
}

export function probePathPattern(appId: string): string {
  return `^/apps/${appId}/probes/([^/?#]+)$`;
}

function probeCard(appId: string, probeId: string): ReferenceCard {
  return { title: `Probe ${probeId}`, iconKey: PROBE_KIND, href: probeHref(appId, probeId) };
}

function accessFor(appId: string, ref: ResourceRef): ResolveAccess {
  const isProbe = ref.app === appId && ref.kind === PROBE_KIND;
  if (!isProbe) return RESOLVE_ACCESS.notFound;
  if (ref.id.startsWith(GRANTED_PREFIX)) return RESOLVE_ACCESS.granted;
  if (ref.id.startsWith(FORBIDDEN_PREFIX)) return RESOLVE_ACCESS.forbidden;
  return RESOLVE_ACCESS.notFound;
}

function resolveOne(appId: string, ref: ResourceRef): ResolveResult {
  const access = accessFor(appId, ref);
  switch (access) {
    case RESOLVE_ACCESS.granted:
      return { ref, access, card: probeCard(appId, ref.id) };
    case RESOLVE_ACCESS.forbidden:
    case RESOLVE_ACCESS.notFound:
      return { ref, access };
  }
}

function decodeProbeId(encoded: string): string | null {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

export function createProbeResolver(appId: string): ReferenceResolver {
  const pattern = new RegExp(probePathPattern(appId));
  return {
    async resolve(_ctx, refs) {
      return refs.map((ref) => resolveOne(appId, ref));
    },
    async match(_ctx, input) {
      const encoded = pattern.exec(input)?.[1];
      if (encoded === undefined) return null;
      const id = decodeProbeId(encoded);
      if (id === null) return null;
      return { app: appId, kind: PROBE_KIND, id };
    },
  };
}

export function createProbeEmbedder(appId: string): ReferenceEmbedder {
  return {
    async embed(_ctx, ref, maxBlocks) {
      const access = accessFor(appId, ref);
      switch (access) {
        case RESOLVE_ACCESS.granted: {
          const blocks = [{ type: "paragraph", text: `Probe ${ref.id}` } as const];
          return {
            access,
            card: probeCard(appId, ref.id),
            blocks: blocks.slice(0, maxBlocks),
            truncated: blocks.length > maxBlocks,
          };
        }
        case RESOLVE_ACCESS.forbidden:
        case RESOLVE_ACCESS.notFound:
          return { access };
      }
    },
  };
}
