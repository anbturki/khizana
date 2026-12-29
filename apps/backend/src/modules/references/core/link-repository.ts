import type { KeysetCursor, KeysetPage } from "@anbase/db";
import type { MentionDiff, MentionEntry } from "@khizana/host-sdk";
import type {
  LinkDirection,
  LinkKind,
  LinkOrigin,
  ResourceRef,
  TargetState,
} from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";

export const LINK_STORE_KINDS = ["postgres"] as const;
export type LinkStoreKind = (typeof LINK_STORE_KINDS)[number];

export interface NewLink {
  readonly from: ResourceRef;
  readonly to: ResourceRef;
  readonly kind: LinkKind;
  readonly origin: LinkOrigin;
  readonly createdBy: string;
}

export interface Link extends NewLink {
  readonly id: string;
  readonly workspaceId: string;
  readonly targetState: TargetState;
  readonly createdAt: Date;
}

interface LinkQueryBase {
  readonly anchor: ResourceRef;
  /** Absent or empty: every kind. */
  readonly kinds?: readonly LinkKind[];
  readonly cursor: KeysetCursor<string> | null;
  readonly limit: number;
}

/**
 * Every live link from the anchor, whatever app the far end is in: the caller renders a far end
 * it cannot open as unavailable. Symmetric links count from either end and come back with `from`
 * set to the anchor.
 */
export interface OutgoingLinkQuery extends LinkQueryBase {
  readonly direction: Extract<LinkDirection, "outgoing">;
}

/** Live non-symmetric links to the anchor whose source app the caller may access. */
export interface IncomingLinkQuery extends LinkQueryBase {
  readonly direction: Extract<LinkDirection, "incoming">;
  /** Filtered in SQL, so pages stay full at app level. */
  readonly accessibleApps: ReadonlySet<string>;
}

export type LinkQuery = OutgoingLinkQuery | IncomingLinkQuery;

export interface MentionChanges extends MentionDiff {
  /** Mentions kept whose target version changed. */
  readonly updated: readonly ResourceRef[];
}

export interface InsertedLink {
  readonly link: Link;
  readonly created: boolean;
}

export interface LinkRepository {
  /** Idempotent: an existing live link with the same ends, kind and origin is returned as is. */
  insert(workspaceId: string, link: NewLink): Promise<InsertedLink>;
  /** Live links only. */
  findById(workspaceId: string, linkId: string): Promise<Link | null>;
  /** Makes the live `mention`-origin links from `from` exactly `entries`, versions included. */
  replaceMentions(
    workspaceId: string,
    from: ResourceRef,
    entries: readonly MentionEntry[],
    actor: string,
  ): Promise<MentionChanges>;
  softDelete(workspaceId: string, linkId: string, at: Date): Promise<boolean>;
  /** Symmetric links match either end. */
  softDeleteManualFrom(workspaceId: string, from: ResourceRef, at: Date): Promise<number>;
  /** Returns the number of live links whose target state changed. */
  setTargetState(workspaceId: string, target: ResourceRef, state: TargetState): Promise<number>;
  /** Deletes a batch of the links stored from the app, live or not; 0 once none is left. */
  deleteBatchFromApp(workspaceId: string, app: string, limit: number): Promise<number>;
  /** Marks a batch of other apps' live links to the app as pointing at deleted targets. */
  tombstoneBatchToApp(workspaceId: string, app: string, limit: number): Promise<number>;
  /** Newest first. See `OutgoingLinkQuery` and `IncomingLinkQuery`. */
  list(workspaceId: string, query: LinkQuery): Promise<KeysetPage<Link>>;
  /**
   * True when `from` is reachable from `to` over live links of `kind`, and also when the walk
   * from `to` is longer than `maxDepth` links, so the bound can never hide a cycle.
   */
  wouldCycle(
    workspaceId: string,
    from: ResourceRef,
    to: ResourceRef,
    kind: LinkKind,
    maxDepth: number,
  ): Promise<boolean>;
  /** Symmetric links count from either end. */
  countOutgoing(workspaceId: string, from: ResourceRef, kind: LinkKind): Promise<number>;
}

export interface ReferenceTxScope {
  readonly links: LinkRepository;
  readonly audit: AuditPort;
}
