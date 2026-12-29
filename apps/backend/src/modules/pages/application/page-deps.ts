import {
  ACCESS_MIN_ROLE,
  type AgentIdentity,
  type MiniAppAccent,
  type PageKind,
} from "@khizana/shared/host";
import type { AuditPort } from "../../audit/core/audit-port";
import type { AuditedCall } from "../../audit/core/run-audited";
import type { CallContext } from "../../shared/call-context";
import type { UnitOfWork } from "../../shared/unit-of-work";
import type { MembershipPort } from "../../workspaces/core/membership-port";
import { requireMember } from "../../workspaces/core/require-member";
import type { PageDerivedData } from "./page-derived";
import type { KindContent, PageKindRegistry } from "./page-kinds/page-kind-port";
import type { PageMarkdownCodec } from "./page-markdown";
import { ancestors } from "./page-rules";
import type { PageSectionSearch } from "./page-section-search";
import type { PageNode, PageRepository, PageTxScope, StoredPage, StoredSpace } from "./page-store";

export interface PageUseCaseDeps {
  readonly membership: MembershipPort;
  /** Reads outside a transaction. */
  readonly pages: PageRepository;
  readonly uow: UnitOfWork<PageTxScope>;
  readonly failureSink: AuditPort;
  readonly now: () => Date;
  readonly newId: () => string;
  readonly derived: PageDerivedData;
  readonly markdown: PageMarkdownCodec;
  readonly sectionSearch: PageSectionSearch;
  readonly kinds: PageKindRegistry;
}

export type WorkspaceCall = AuditedCall & { readonly workspaceId: string };

export interface PageCrumb {
  readonly id: string;
  readonly title: string;
  readonly icon: string | null;
}

export interface PageTreeItem extends PageCrumb {
  readonly spaceId: string;
  readonly parentId: string | null;
  readonly position: number;
  readonly kind: PageKind;
  readonly archivedAt: Date | null;
  readonly createdBy: string;
  readonly updatedBy: string;
  readonly createdAgent: AgentIdentity | null;
  readonly updatedAgent: AgentIdentity | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PageView extends PageTreeItem {
  /** The content of the page's kind. */
  readonly doc: KindContent;
  readonly docVersion: number;
  /** From the space's root page down to the parent. */
  readonly ancestors: readonly PageCrumb[];
}

export interface SpaceView {
  readonly id: string;
  readonly rootPageId: string;
  readonly name: string;
  readonly icon: string | null;
  readonly accent: MiniAppAccent;
  readonly landingPageId: string | null;
  readonly ownerApp: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export function readAccess(deps: Pick<PageUseCaseDeps, "membership">, ctx: CallContext) {
  return requireMember(deps.membership, ctx, ACCESS_MIN_ROLE.read);
}

export function writeAccess(deps: Pick<PageUseCaseDeps, "membership">, ctx: CallContext) {
  return requireMember(deps.membership, ctx, ACCESS_MIN_ROLE.write);
}

export function auditDepsOf(deps: PageUseCaseDeps) {
  return { uow: deps.uow, failureSink: deps.failureSink, clock: deps.now };
}

function toCrumb(node: PageCrumb): PageCrumb {
  return { id: node.id, title: node.title, icon: node.icon };
}

export function toTreeItem(node: PageNode): PageTreeItem {
  const { id, spaceId, parentId, position, title, icon, kind, deletedAt } = node;
  return {
    id,
    spaceId,
    parentId,
    position,
    title,
    icon,
    kind,
    archivedAt: deletedAt,
    createdBy: node.createdBy,
    updatedBy: node.updatedBy,
    createdAgent: node.createdAgent,
    updatedAgent: node.updatedAgent,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
  };
}

export function toPageView(page: StoredPage, tree: readonly PageNode[]): PageView {
  return {
    ...toTreeItem(page),
    doc: page.doc,
    docVersion: page.docVersion,
    ancestors: ancestors(tree, page).map(toCrumb),
  };
}

export async function loadPageView(pages: PageRepository, page: StoredPage): Promise<PageView> {
  return toPageView(page, await pages.listTree(page.workspaceId, page.spaceId));
}

export function toSpaceView(space: StoredSpace): SpaceView {
  const { id, rootPageId, name, icon, accent, landingPageId, ownerApp, createdAt, updatedAt } =
    space;
  return { id, rootPageId, name, icon, accent, landingPageId, ownerApp, createdAt, updatedAt };
}
