import type { KeysetCursorCodec } from "@anbase/db";
import { ForbiddenError, NotFoundError, UnprocessableError } from "@anbase/errors";
import type {
  EmbedBlock,
  LinkEntry,
  LinkView,
  MentionEntry,
  OwnRef,
  ReferenceCard,
  ResolveContext,
  ResolvedRef,
} from "@khizana/host-sdk";
import {
  CONTENT_LINK_KINDS,
  formatRef,
  type HostLimits,
  type LinkDirection,
  type LinkKind,
  type LinkOrigin,
  type ResolverCapability,
  type ResourceRef,
  type TargetState,
  VIEWER_STATES,
  type WorkspaceRole,
} from "@khizana/shared/host";
import type { AuditPort, AuditTarget } from "../../audit/core/audit-port";
import type { AppAccess, AppAccessPort } from "../../shared/app-access-port";
import type { UnitOfWork } from "../../shared/unit-of-work";
import { meetsRole } from "../../workspaces/core/membership-port";
import type { GuardedResolver } from "./guarded-resolve";
import type { Link, LinkRepository, ReferenceTxScope } from "./link-repository";
import type { LinkKindRule, ResolverRegistry } from "./resolver-registry-port";

export interface CreateLinkInput {
  readonly from: ResourceRef;
  readonly to: ResourceRef;
  readonly kind: LinkKind;
}

export interface CreatedLink {
  readonly link: LinkView;
  /** False when the same link already existed. */
  readonly created: boolean;
}

export interface SyncMentionsInput {
  readonly from: OwnRef;
  readonly entries: readonly MentionEntry[];
}

export interface TombstoneInput {
  readonly target: OwnRef;
  readonly state: TargetState;
}

export interface LinkListQuery {
  readonly anchor: ResourceRef;
  readonly direction: LinkDirection;
  readonly kinds?: readonly LinkKind[];
  readonly cursor?: string;
  readonly limit?: number;
}

export interface ReferenceContent {
  readonly ref: ResourceRef;
  readonly uri: string;
  readonly card: ReferenceCard;
  readonly blocks: readonly EmbedBlock[];
  readonly truncated: boolean;
}

export interface ReferenceUseCaseDeps {
  readonly appAccess: AppAccessPort;
  readonly registry: ResolverRegistry;
  readonly guarded: GuardedResolver;
  /** Reads outside a transaction. */
  readonly links: LinkRepository;
  readonly uow: UnitOfWork<ReferenceTxScope>;
  readonly failureSink: AuditPort;
  readonly clock: () => Date;
  readonly limits: HostLimits;
  readonly cursors: Pick<KeysetCursorCodec, "decode">;
}

export const EDITOR: WorkspaceRole = "editor";
export const MANUAL_ORIGIN = "manual" satisfies LinkOrigin;
const DELETED_STATE = "deleted" satisfies TargetState;
export const VERSIONS = "versions" satisfies ResolverCapability;
const LINK_TARGET_KIND = "link";

export function sameResource(left: ResourceRef, right: ResourceRef): boolean {
  return left.app === right.app && left.kind === right.kind && left.id === right.id;
}

export function unversioned(ref: ResourceRef): ResourceRef {
  return { app: ref.app, kind: ref.kind, id: ref.id };
}

export function ownedBy(app: string, ref: OwnRef): ResourceRef {
  return { app, kind: ref.kind, id: ref.id };
}

export function linkTarget(linkId: string): AuditTarget {
  return { kind: LINK_TARGET_KIND, id: linkId };
}

export function isContentKind(kind: string): boolean {
  return CONTENT_LINK_KINDS.some((contentKind) => contentKind === kind);
}

export function toLinkView(link: Link): LinkView {
  return {
    id: link.id,
    kind: link.kind,
    origin: link.origin,
    from: link.from,
    to: link.to,
    targetState: link.targetState,
    createdAt: link.createdAt.toISOString(),
  };
}

export { resolveContext } from "../../shared/call-context";

export function requireRole(access: AppAccess, minRole: WorkspaceRole): void {
  if (!meetsRole(access.role, minRole)) throw new ForbiddenError();
}

export function requireAccessible(access: AppAccess, app: string): void {
  if (!access.accessible.has(app)) throw new NotFoundError();
}

export function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

/** Symmetric links are stored once, ends ordered by their reference. */
export function canonicalEnds(rule: LinkKindRule, from: ResourceRef, to: ResourceRef) {
  const inOrder = !rule.symmetric || formatRef(from) <= formatRef(to);
  return inOrder ? { from, to } : { from: to, to: from };
}

function unavailable(ref: ResourceRef): ResolvedRef {
  return { ref, uri: formatRef(ref), state: VIEWER_STATES.unavailable, card: null };
}

export function resolvedFrom(
  ref: ResourceRef,
  cards: ReadonlyMap<string, ReferenceCard>,
): ResolvedRef {
  const card = cards.get(formatRef(ref));
  if (card === undefined) return unavailable(ref);
  return { ref, uri: formatRef(ref), state: VIEWER_STATES.available, card };
}

export function outgoingEntry(link: Link, cards: ReadonlyMap<string, ReferenceCard>): LinkEntry {
  const far = resolvedFrom(link.to, cards);
  const tombstoned = far.state === VIEWER_STATES.available && link.targetState === DELETED_STATE;
  if (!tombstoned) return { link: toLinkView(link), far };
  return { link: toLinkView(link), far: { ...far, state: VIEWER_STATES.deleted, card: null } };
}

/** Null when the viewer may not open the source: a private backlink is omitted, not counted. */
export function incomingEntry(
  link: Link,
  cards: ReadonlyMap<string, ReferenceCard>,
): LinkEntry | null {
  const far = resolvedFrom(link.from, cards);
  if (far.state !== VIEWER_STATES.available) return null;
  return { link: toLinkView(link), far };
}

export function mentionKey(entry: MentionEntry): string {
  return `${entry.kind} ${formatRef(unversioned(entry.to))}`;
}

export async function requireGranted(
  guarded: GuardedResolver,
  ctx: ResolveContext,
  refs: readonly ResourceRef[],
  access: AppAccess,
): Promise<void> {
  const cards = await guarded.cards(ctx, refs, access.accessible);
  const allGranted = refs.every((ref) => cards.has(formatRef(ref)));
  if (!allGranted) throw new NotFoundError();
}
