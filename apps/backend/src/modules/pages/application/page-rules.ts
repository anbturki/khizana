import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import type { Actor } from "@khizana/host-sdk";
import {
  type AgentIdentity,
  bodyFieldOf,
  PAGE_BODY_FIELD,
  PAGE_ERROR_CODES,
  PAGE_IMPORT_ENDINGS,
  PAGE_LIMITS,
  PAGE_RESOURCE_KIND,
  type PageBodyField,
  type PageKind,
} from "@khizana/shared/host";
import { z } from "zod";
import type { AuditTarget } from "../../audit/core/audit-port";
import type { KindContent, PageKindAdapter } from "./page-kinds/page-kind-port";
import type { PageNode } from "./page-store";

const SPACE_TARGET_KIND = "space";
const VALIDATION_FAILED = "Validation failed.";
const pageIdSchema = z.uuid();
const textEncoder = new TextEncoder();

/** How a page without a title reads anywhere outside the editor. */
export const UNTITLED_PAGE = "Untitled";

export function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export function pageTarget(id: string): AuditTarget {
  return { kind: PAGE_RESOURCE_KIND, id };
}

export function spaceTarget(id: string): AuditTarget {
  return { kind: SPACE_TARGET_KIND, id };
}

export interface PageAuthor {
  /** The member a write is recorded under: an agent or job acts for its user. */
  readonly memberId: string;
  readonly agent: AgentIdentity | null;
}

export function authorOf(actor: Actor): PageAuthor {
  return { memberId: actor.userId ?? actor.id, agent: actor.agent ?? null };
}

export function createdStamp(author: PageAuthor) {
  return { createdBy: author.memberId, createdAgent: author.agent };
}

/** A person's edit clears the agent, so `updatedAgent` always names the last writer. */
export function updatedStamp(author: PageAuthor) {
  return { updatedBy: author.memberId, updatedAgent: author.agent };
}

export function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

export function isPageId(id: string): boolean {
  return pageIdSchema.safeParse(id).success;
}

/** A malformed id names nothing, so it reads as not found rather than invalid. */
export function requireId(id: string): string {
  if (!isPageId(id)) throw new NotFoundError();
  return id;
}

export function checkedTitle(raw: string): string {
  const title = raw.trim();
  if (title.length > PAGE_LIMITS.titleChars) {
    throw invalid("title", `A title is at most ${PAGE_LIMITS.titleChars} characters.`);
  }
  return title;
}

export function checkedIcon(raw: string | null): string | null {
  if (raw === null) return null;
  const icon = raw.trim();
  if (icon === "") return null;
  if (icon.length > PAGE_LIMITS.iconChars) {
    throw invalid("icon", `An icon is at most ${PAGE_LIMITS.iconChars} characters.`);
  }
  return icon;
}

export function checkedSpaceName(raw: string): string {
  const name = raw.trim();
  if (name === "") throw invalid("name", "A space needs a name.");
  if (name.length > PAGE_LIMITS.spaceNameChars) {
    throw invalid("name", `A name is at most ${PAGE_LIMITS.spaceNameChars} characters.`);
  }
  return name;
}

export function bodyTooLarge(
  maxBytes: number = PAGE_LIMITS.docMaxBytes,
  path: PageBodyField = PAGE_BODY_FIELD.doc,
): UnprocessableError {
  return new UnprocessableError(
    [{ path, message: `A page body is at most ${maxBytes} bytes.` }],
    VALIDATION_FAILED,
    { maxBytes },
    PAGE_ERROR_CODES.tooLarge,
  );
}

export function unknownSection(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "section", message: "No section of this page has this id or heading." }],
    VALIDATION_FAILED,
    undefined,
    PAGE_ERROR_CODES.unknownSection,
  );
}

export function ambiguousSection(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "section", message: "Several sections have this heading; send the sectionId." }],
    VALIDATION_FAILED,
    undefined,
    PAGE_ERROR_CODES.ambiguousSection,
  );
}

export function markdownWouldLose(): ConflictError {
  return new ConflictError(
    "This page holds a block markdown cannot carry; edit blocks by id instead.",
    undefined,
    PAGE_ERROR_CODES.markdownWouldLose,
  );
}

export function pathExists(path: string): ConflictError {
  return new ConflictError(
    `A page already exists at ${path}; send onConflict skip or update.`,
    undefined,
    PAGE_ERROR_CODES.pathExists,
  );
}

export function unsupportedImport(): UnprocessableError {
  return new UnprocessableError(
    [
      {
        path: "fileId",
        message: `Pages import files ending in ${PAGE_IMPORT_ENDINGS.join(", ")}.`,
      },
    ],
    VALIDATION_FAILED,
    undefined,
    PAGE_ERROR_CODES.unsupportedImport,
  );
}

export function kindUnavailable(kind: PageKind): UnprocessableError {
  return new UnprocessableError(
    [{ path: "kind", message: `Pages of kind ${kind} are not available yet.` }],
    VALIDATION_FAILED,
    { kind },
    PAGE_ERROR_CODES.kindUnavailable,
  );
}

/** A body field that does not fit the page's kind: a doc page takes `doc`, others `content`. */
export function wrongBodyField(kind: PageKind, sent: string): UnprocessableError {
  const expected = bodyFieldOf(kind);
  return new UnprocessableError(
    [{ path: sent, message: `A ${kind} page takes its body in ${expected}, not ${sent}.` }],
    VALIDATION_FAILED,
    { kind, expected },
    PAGE_ERROR_CODES.kindMismatch,
  );
}

/** A markdown read or edit of a page whose kind has no markdown form. */
export function kindMismatch(kind: PageKind): UnprocessableError {
  return new UnprocessableError(
    [{ path: "pageId", message: `A ${kind} page has no markdown form; read its content instead.` }],
    VALIDATION_FAILED,
    { kind },
    PAGE_ERROR_CODES.kindMismatch,
  );
}

/** A body as its kind reads it, within its kind's size limit and the file limit every page shares. */
export function checkedContent(adapter: PageKindAdapter, raw: unknown): KindContent {
  const field = bodyFieldOf(adapter.kind);
  const parsed = adapter.parseContent(raw);
  if (!parsed.ok) {
    const issues = parsed.issues.map((issue) => ({
      path: [field, ...issue.path].join("."),
      message: issue.message,
    }));
    throw new UnprocessableError(issues);
  }
  const bytes = textEncoder.encode(JSON.stringify(parsed.content)).length;
  if (bytes > adapter.maxBytes) throw bodyTooLarge(adapter.maxBytes, field);
  if (adapter.fileIds(parsed.content).length > PAGE_LIMITS.filesPerPage) {
    throw new UnprocessableError(
      [{ path: field, message: `A page shows at most ${PAGE_LIMITS.filesPerPage} files.` }],
      VALIDATION_FAILED,
      { maxFiles: PAGE_LIMITS.filesPerPage },
      PAGE_ERROR_CODES.tooManyFiles,
    );
  }
  return parsed.content;
}

export function versionConflict(currentVersion: number): ConflictError {
  return new ConflictError(
    "The page changed since it was read.",
    { currentVersion },
    PAGE_ERROR_CODES.versionConflict,
  );
}

export function quotaExceeded(): ConflictError {
  return new ConflictError(
    `A workspace holds at most ${PAGE_LIMITS.pagesPerWorkspace} pages.`,
    { maxPages: PAGE_LIMITS.pagesPerWorkspace },
    PAGE_ERROR_CODES.quotaExceeded,
  );
}

export function invalidMove(message: string): ConflictError {
  return new ConflictError(message, undefined, PAGE_ERROR_CODES.invalidMove);
}

export function parentArchived(): ConflictError {
  return new ConflictError(
    "Restore the page above it first.",
    undefined,
    PAGE_ERROR_CODES.parentArchived,
  );
}

export function pageArchived(): ConflictError {
  return new ConflictError(
    "The page is in the trash; restore it first.",
    undefined,
    PAGE_ERROR_CODES.archived,
  );
}

export function requirePageRoom(live: number, adding: number): void {
  if (live + adding > PAGE_LIMITS.pagesPerWorkspace) throw quotaExceeded();
}

export function changedFields(patch: object): string[] {
  return Object.entries(patch)
    .filter(([, value]) => value !== undefined)
    .map(([field]) => field);
}

export function isLive(node: Pick<PageNode, "deletedAt">): boolean {
  return node.deletedAt === null;
}

/** Live children of `parentId`, in position order. */
export function liveChildren(nodes: readonly PageNode[], parentId: string): PageNode[] {
  return nodes
    .filter((node) => node.parentId === parentId && isLive(node))
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}

/** The page and everything below it, archived pages included, parents before children. */
export function subtree(nodes: readonly PageNode[], rootId: string): PageNode[] {
  const byParent = new Map<string, PageNode[]>();
  for (const node of nodes) {
    if (node.parentId === null) continue;
    byParent.set(node.parentId, [...(byParent.get(node.parentId) ?? []), node]);
  }
  const root = nodes.find((node) => node.id === rootId);
  if (root === undefined) return [];
  const ordered: PageNode[] = [root];
  const seen = new Set([root.id]);
  for (let index = 0; index < ordered.length; index += 1) {
    const current = ordered[index];
    const children = current === undefined ? [] : (byParent.get(current.id) ?? []);
    for (const child of children) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      ordered.push(child);
    }
  }
  return ordered;
}

export function ancestors(nodes: readonly PageNode[], page: PageNode): PageNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const chain: PageNode[] = [];
  let parentId = page.parentId;
  while (parentId !== null && chain.length < nodes.length) {
    const parent = byId.get(parentId);
    if (parent === undefined) break;
    chain.unshift(parent);
    parentId = parent.parentId;
  }
  return chain;
}

/** Puts `pageId` at `position` among `siblings` and numbers the row from zero. */
export function insertAt(
  siblings: readonly PageNode[],
  pageId: string,
  position: number | undefined,
): string[] {
  const others = siblings.map((node) => node.id).filter((id) => id !== pageId);
  const index = Math.min(Math.max(position ?? others.length, 0), others.length);
  return [...others.slice(0, index), pageId, ...others.slice(index)];
}
