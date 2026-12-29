export const REF_CONTRACT_VERSION = 1;
export const REF_URI_SCHEME = "khizana";

export const HOST_LINK_KINDS = [
  "mentions",
  "related",
  "parent",
  "blocks",
  "duplicates",
  "embeds",
  "derived-from",
] as const;
export type HostLinkKind = (typeof HOST_LINK_KINDS)[number];
export const CONTENT_LINK_KINDS = ["mentions", "embeds"] as const satisfies readonly HostLinkKind[];
export type ContentLinkKind = (typeof CONTENT_LINK_KINDS)[number];
export const SYMMETRIC_LINK_KINDS = ["related"] as const satisfies readonly HostLinkKind[];
export type SymmetricLinkKind = (typeof SYMMETRIC_LINK_KINDS)[number];
export type AppLinkKind = `${string}.${string}`;
export type LinkKind = HostLinkKind | AppLinkKind;

const APP_LINK_KIND_SEPARATOR = ".";

/** The shape of a link kind; whether one is declared is the registry's question. */
export function isLinkKind(value: string): value is LinkKind {
  const isHostKind = HOST_LINK_KINDS.some((kind) => kind === value);
  const separator = value.indexOf(APP_LINK_KIND_SEPARATOR);
  const isAppKind = separator > 0 && separator < value.length - 1;
  return isHostKind || isAppKind;
}

export interface LinkKindTraits {
  readonly symmetric: boolean;
  readonly acyclic: boolean;
  readonly maxOutgoing: number | null;
}
export const HOST_LINK_KIND_TRAITS = {
  mentions: { symmetric: false, acyclic: false, maxOutgoing: null },
  related: { symmetric: true, acyclic: false, maxOutgoing: null },
  parent: { symmetric: false, acyclic: true, maxOutgoing: 1 },
  blocks: { symmetric: false, acyclic: true, maxOutgoing: null },
  duplicates: { symmetric: false, acyclic: false, maxOutgoing: 1 },
  embeds: { symmetric: false, acyclic: false, maxOutgoing: null },
  "derived-from": { symmetric: false, acyclic: true, maxOutgoing: null },
} as const satisfies Record<HostLinkKind, LinkKindTraits>;

export const LINK_ORIGINS = ["mention", "manual", "system"] as const;
export type LinkOrigin = (typeof LINK_ORIGINS)[number];
export const LINK_DIRECTIONS = ["outgoing", "incoming"] as const;
export type LinkDirection = (typeof LINK_DIRECTIONS)[number];
export const TARGET_STATES = ["live", "deleted"] as const;
export type TargetState = (typeof TARGET_STATES)[number];
export const RENDER_MODES = ["link", "inline", "card", "embed"] as const;
export type RenderMode = (typeof RENDER_MODES)[number];
export const RESOLVER_CAPABILITIES = ["match", "embed", "versions"] as const;
export type ResolverCapability = (typeof RESOLVER_CAPABILITIES)[number];
export const CARD_TONES = ["neutral", "info", "success", "warning", "danger"] as const;
export type CardTone = (typeof CARD_TONES)[number];
export const EMBED_BLOCK_TYPES = ["heading", "paragraph", "list", "code", "quote"] as const;
export type EmbedBlockType = (typeof EMBED_BLOCK_TYPES)[number];

export const RESOLVE_ACCESS = {
  granted: "granted",
  forbidden: "forbidden",
  notFound: "not_found",
} as const;
export type ResolveAccess = (typeof RESOLVE_ACCESS)[keyof typeof RESOLVE_ACCESS];
export const VIEWER_STATES = {
  available: "available",
  unavailable: "unavailable",
  deleted: "deleted",
} as const;
export type ViewerState = (typeof VIEWER_STATES)[keyof typeof VIEWER_STATES];

export interface ResourceRef {
  readonly app: string;
  readonly kind: string;
  readonly id: string;
  readonly version?: string;
}

const SCHEME_SEPARATOR = ":";
const PATH_SEPARATOR = "/";
const QUERY_SEPARATOR = "?";
const VERSION_PARAM = "version";
const REF_SEGMENT_COUNT = 3;

export function formatRef(ref: ResourceRef): string {
  const segments = [ref.app, ref.kind, ref.id].map(encodeURIComponent);
  const uri = `${REF_URI_SCHEME}${SCHEME_SEPARATOR}${segments.join(PATH_SEPARATOR)}`;
  if (ref.version === undefined) return uri;
  const query = new URLSearchParams({ [VERSION_PARAM]: ref.version });
  return `${uri}${QUERY_SEPARATOR}${query}`;
}

function decodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function isNonEmpty(value: string | null | undefined): value is string {
  return value !== undefined && value !== null && value !== "";
}

function parsePath(path: string): ResourceRef | null {
  const segments = path.split(PATH_SEPARATOR).map(decodeSegment);
  if (segments.length !== REF_SEGMENT_COUNT) return null;
  const [app, kind, id] = segments;
  const complete = isNonEmpty(app) && isNonEmpty(kind) && isNonEmpty(id);
  if (!complete) return null;
  return { app, kind, id };
}

function parseVersion(query: string): string | null {
  const params = new URLSearchParams(query);
  const keys = [...params.keys()];
  const onlyVersion = keys.length === 1 && keys[0] === VERSION_PARAM;
  if (!onlyVersion) return null;
  const version = params.get(VERSION_PARAM);
  return isNonEmpty(version) ? version : null;
}

/** Scheme is compared case-insensitively (RFC 3986 section 3.1); app, kind and id are case-sensitive. */
export function parseRef(uri: string): ResourceRef | null {
  const schemeEnd = uri.indexOf(SCHEME_SEPARATOR);
  if (schemeEnd < 0) return null;
  if (uri.slice(0, schemeEnd).toLowerCase() !== REF_URI_SCHEME) return null;

  const [path = "", query, ...extra] = uri.slice(schemeEnd + 1).split(QUERY_SEPARATOR);
  if (extra.length) return null;
  const ref = parsePath(path);
  if (ref === null || query === undefined) return ref;

  const version = parseVersion(query);
  if (version === null) return null;
  return { ...ref, version };
}
