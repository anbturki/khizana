import type { AgentIdentity, MiniAppAccent, PageKind } from "@khizana/shared/host";
import type { AuditedScope } from "../../audit/core/run-audited";
import type { KindContent } from "./page-kinds/page-kind-port";

export interface PageNode {
  readonly id: string;
  readonly spaceId: string;
  readonly parentId: string | null;
  readonly position: number;
  readonly title: string;
  readonly icon: string | null;
  readonly kind: PageKind;
  readonly deletedAt: Date | null;
  readonly createdBy: string;
  readonly updatedBy: string;
  /** The agent behind the write, null when a person made it in the app. */
  readonly createdAgent: AgentIdentity | null;
  readonly updatedAgent: AgentIdentity | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface StoredPage extends PageNode {
  readonly workspaceId: string;
  readonly doc: KindContent;
  readonly docVersion: number;
}

/** What a reference to a page shows without its body. */
export type PageHead = Pick<StoredPage, "id" | "title" | "kind" | "deletedAt" | "docVersion">;

export interface NewPage {
  readonly id: string;
  readonly workspaceId: string;
  readonly spaceId: string;
  readonly parentId: string | null;
  readonly position: number;
  readonly title: string;
  readonly icon: string | null;
  readonly kind: PageKind;
  readonly doc: KindContent;
  readonly createdBy: string;
  readonly createdAgent: AgentIdentity | null;
}

export interface PageContentPatch {
  readonly title?: string;
  readonly icon?: string | null;
  /** Bumps `doc_version` only while it still equals `expectedDocVersion`. */
  readonly doc?: { readonly body: KindContent; readonly expectedDocVersion: number };
  readonly updatedBy: string;
  readonly updatedAgent: AgentIdentity | null;
  readonly updatedAt: Date;
}

export interface PagePlacement {
  readonly id: string;
  readonly spaceId: string;
  readonly parentId: string | null;
  readonly position: number;
}

export interface StoredSpace {
  readonly id: string;
  readonly workspaceId: string;
  readonly rootPageId: string;
  readonly name: string;
  readonly icon: string | null;
  readonly accent: MiniAppAccent;
  readonly landingPageId: string | null;
  readonly ownerApp: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type NewSpace = Pick<
  StoredSpace,
  "id" | "workspaceId" | "rootPageId" | "name" | "icon" | "accent" | "ownerApp"
>;

export interface SpacePatch {
  readonly name?: string;
  readonly icon?: string | null;
  readonly accent?: MiniAppAccent;
  readonly landingPageId?: string | null;
}

/** Every method is scoped to one workspace: a row of another workspace reads as missing. */
export interface PageRepository {
  findPage(workspaceId: string, id: string): Promise<StoredPage | null>;
  /**
   * Holds the spaces' rows until the transaction ends, taken in id order, so two changes to one
   * space's tree run one after the other.
   */
  lockSpaces(workspaceId: string, spaceIds: readonly string[]): Promise<void>;
  /** The named pages that exist, archived ones included, without their bodies. */
  findNodes(workspaceId: string, ids: readonly string[]): Promise<readonly PageNode[]>;
  /** Every page of the space, archived ones included, by parent then position. */
  listTree(workspaceId: string, spaceId: string): Promise<readonly PageNode[]>;
  /** The newest `limit` archived pages, newest first. */
  listArchived(workspaceId: string, limit: number): Promise<readonly PageNode[]>;
  /** The named pages that exist, archived ones included, with their version but no body. */
  findHeads(workspaceId: string, ids: readonly string[]): Promise<readonly PageHead[]>;
  /** The named pages that exist, with their bodies. */
  findPages(workspaceId: string, ids: readonly string[]): Promise<readonly StoredPage[]>;
  countLive(workspaceId: string): Promise<number>;
  insertPage(page: NewPage): Promise<StoredPage>;
  /** Null when the page is missing or a doc write found another version. */
  updatePage(workspaceId: string, id: string, patch: PageContentPatch): Promise<StoredPage | null>;
  place(workspaceId: string, placements: readonly PagePlacement[]): Promise<void>;
  setDeletedAt(workspaceId: string, ids: readonly string[], deletedAt: Date | null): Promise<void>;
  findSpace(workspaceId: string, id: string): Promise<StoredSpace | null>;
  /** Spaces whose root page is not archived, oldest first. */
  listLiveSpaces(workspaceId: string): Promise<readonly StoredSpace[]>;
  insertSpace(space: NewSpace): Promise<StoredSpace>;
  updateSpace(
    workspaceId: string,
    id: string,
    patch: SpacePatch,
    updatedAt: Date,
  ): Promise<StoredSpace | null>;
  /** Clears the landing page of any space that opens on one of these pages. */
  clearLandingPages(workspaceId: string, pageIds: readonly string[]): Promise<void>;
  /** The member's pinned space ids, in their order. */
  listPins(workspaceId: string, memberId: string): Promise<readonly string[]>;
  /** Replaces the member's pins with `spaceIds`, numbered in that order. */
  replacePins(workspaceId: string, memberId: string, spaceIds: readonly string[]): Promise<void>;
  /** The page's saved versions, newest first, without their bodies. */
  listVersions(workspaceId: string, pageId: string): Promise<readonly VersionInfo[]>;
  findVersion(workspaceId: string, pageId: string, version: number): Promise<StoredVersion | null>;
  insertVersion(version: StoredVersion & { readonly workspaceId: string }): Promise<void>;
  deleteVersion(workspaceId: string, pageId: string, version: number): Promise<void>;
  /** Deletes every version but the newest `keep`. */
  thinVersions(workspaceId: string, pageId: string, keep: number): Promise<void>;
}

export interface VersionInfo {
  readonly pageId: string;
  readonly version: number;
  readonly actorId: string;
  readonly agent: AgentIdentity | null;
  readonly createdAt: Date;
}

export interface StoredVersion extends VersionInfo {
  readonly doc: KindContent;
}

export interface PageTxScope extends AuditedScope {
  readonly pages: PageRepository;
}
