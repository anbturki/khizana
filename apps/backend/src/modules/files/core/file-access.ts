import { ForbiddenError, NotFoundError } from "@anbase/errors";
import type { Actor } from "@khizana/host-sdk";
import {
  type FileStatus,
  formatRef,
  type ResourceRef,
  type WorkspaceRole,
} from "@khizana/shared/host";
import type { AppAccess } from "../../shared/app-access-port";
import { type CallContext, resolveContext } from "../../shared/call-context";
import { meetsRole } from "../../workspaces/core/membership-port";
import type { FileUseCaseDeps } from "./file-deps";
import type { FileRow } from "./file-repository";

export const FILE_STATUS = {
  pending: "pending",
  staged: "staged",
  attached: "attached",
  deleted: "deleted",
} as const satisfies Record<FileStatus, FileStatus>;
export const LIVE_STATUSES = [
  FILE_STATUS.pending,
  FILE_STATUS.staged,
  FILE_STATUS.attached,
] as const satisfies readonly FileStatus[];
export const EDITOR: WorkspaceRole = "editor";

/** The member behind the call: a job or an agent acts for its user. */
export function uploaderOf(actor: Actor): string {
  return actor.userId ?? actor.id;
}

export function requireAccessible(access: AppAccess, app: string): void {
  if (!access.accessible.has(app)) throw new NotFoundError();
}

export function requireEditor(access: AppAccess): void {
  if (!meetsRole(access.role, EDITOR)) throw new ForbiddenError();
}

function isOwnStaged(row: FileRow, ctx: CallContext): boolean {
  return row.status === FILE_STATUS.staged && row.uploadedBy === uploaderOf(ctx.actor);
}

/** An app sees its attached files, and its staged ones only for the member who uploaded them. */
export function appCanSee(row: FileRow | null, app: string, ctx: CallContext): row is FileRow {
  if (row === null || row.app !== app) return false;
  return row.status === FILE_STATUS.attached || isOwnStaged(row, ctx);
}

function recordRef(row: FileRow): ResourceRef | null {
  if (row.record === null) return null;
  return { app: row.app, kind: row.record.kind, id: row.record.id };
}

/** A member sees an attached file only while the owning app shows them its record. */
export async function memberCanSee(
  deps: Pick<FileUseCaseDeps, "guarded">,
  ctx: CallContext,
  access: AppAccess,
  row: FileRow | null,
): Promise<boolean> {
  if (row === null || !access.accessible.has(row.app)) return false;
  if (row.status === FILE_STATUS.staged) return isOwnStaged(row, ctx);
  const ref = recordRef(row);
  if (row.status !== FILE_STATUS.attached || ref === null) return false;
  const cards = await deps.guarded.cards(
    resolveContext(ctx, access.role),
    [ref],
    access.accessible,
  );
  return cards.has(formatRef(ref));
}
