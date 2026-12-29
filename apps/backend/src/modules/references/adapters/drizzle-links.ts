import {
  fetchKeysetPage,
  type KeysetCursorCodec,
  type KeysetDirection,
  keysetOrderBy,
  keysetSeek,
} from "@anbase/db";
import { type HostDbExecutor, link } from "@khizana/db/host";
import {
  type LinkKind,
  type LinkOrigin,
  type ResourceRef,
  SYMMETRIC_LINK_KINDS,
  type TargetState,
} from "@khizana/shared/host";
import { and, eq, inArray, isNull, ne, notInArray, or, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import type { Link, LinkQuery, LinkRepository, NewLink } from "../core/link-repository";
import { planMentions } from "./mention-plan";

type LinkRow = typeof link.$inferSelect;

const LINK_ORDER = "desc" satisfies KeysetDirection;
const MENTION_ORIGIN = "mention" satisfies LinkOrigin;
const MANUAL_ORIGIN = "manual" satisfies LinkOrigin;
const DELETED_TARGET = "deleted" satisfies TargetState;
const storedLinkId = z.guid();

const ENDS = {
  from: { app: link.fromApp, kind: link.fromKind, id: link.fromId },
  to: { app: link.toApp, kind: link.toKind, id: link.toId },
} as const;
type End = (typeof ENDS)[keyof typeof ENDS];

const LIVE_KEY = [
  link.workspaceId,
  link.fromApp,
  link.fromKind,
  link.fromId,
  link.toApp,
  link.toKind,
  link.toId,
  link.kind,
  link.origin,
];

export interface DrizzleLinkRepositoryOptions {
  readonly cursors: Pick<KeysetCursorCodec, "encode">;
  /** Host symmetric kinds plus the symmetric kinds the installed apps declare. */
  readonly symmetricKinds?: readonly LinkKind[];
}

function isAt(end: End, ref: ResourceRef): SQL | undefined {
  return and(eq(end.app, ref.app), eq(end.kind, ref.kind), eq(end.id, ref.id));
}

function live(workspaceId: string, ...conditions: (SQL | undefined)[]): SQL | undefined {
  return and(eq(link.workspaceId, workspaceId), isNull(link.deletedAt), ...conditions);
}

function sameResource(left: ResourceRef, right: ResourceRef): boolean {
  return left.app === right.app && left.kind === right.kind && left.id === right.id;
}

function toLink(row: LinkRow): Link {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    from: { app: row.fromApp, kind: row.fromKind, id: row.fromId },
    to: { app: row.toApp, kind: row.toKind, id: row.toId, version: row.toVersion ?? undefined },
    kind: row.kind,
    origin: row.origin,
    targetState: row.targetState,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
  };
}

/** An outgoing symmetric link stored with the anchor as `to` is returned with its ends swapped. */
function asListed(query: LinkQuery, stored: Link): Link {
  const storedFromAnchor = sameResource(stored.from, query.anchor);
  if (query.direction === "incoming" || storedFromAnchor) return stored;
  const { version: _version, ...anchorEnd } = stored.to;
  return { ...stored, from: anchorEnd, to: stored.from };
}

function toValues(workspaceId: string, value: NewLink) {
  return {
    workspaceId,
    fromApp: value.from.app,
    fromKind: value.from.kind,
    fromId: value.from.id,
    toApp: value.to.app,
    toKind: value.to.kind,
    toId: value.to.id,
    toVersion: value.to.version ?? null,
    kind: value.kind,
    origin: value.origin,
    createdBy: value.createdBy,
  };
}

export function createDrizzleLinkRepository(
  exec: HostDbExecutor,
  options: DrizzleLinkRepositoryOptions,
): LinkRepository {
  const symmetricKinds = [...(options.symmetricKinds ?? SYMMETRIC_LINK_KINDS)];

  function outgoingFrom(anchor: ResourceRef): SQL | undefined {
    const storedFrom = isAt(ENDS.from, anchor);
    const symmetricTo = and(isAt(ENDS.to, anchor), inArray(link.kind, symmetricKinds));
    return or(storedFrom, symmetricTo);
  }

  function incomingTo(anchor: ResourceRef, accessibleApps: ReadonlySet<string>): SQL | undefined {
    return and(
      isAt(ENDS.to, anchor),
      notInArray(link.kind, symmetricKinds),
      inArray(link.fromApp, [...accessibleApps]),
    );
  }

  function anchoredBy(query: LinkQuery): SQL | undefined {
    switch (query.direction) {
      case "outgoing":
        return outgoingFrom(query.anchor);
      case "incoming":
        return incomingTo(query.anchor, query.accessibleApps);
    }
  }

  async function findLive(workspaceId: string, value: NewLink): Promise<LinkRow | undefined> {
    const [row] = await exec
      .select()
      .from(link)
      .where(
        live(
          workspaceId,
          isAt(ENDS.from, value.from),
          isAt(ENDS.to, value.to),
          eq(link.kind, value.kind),
          eq(link.origin, value.origin),
        ),
      );
    return row;
  }

  async function idsWhere(where: SQL | undefined, limit: number): Promise<string[]> {
    const rows = await exec.select({ id: link.id }).from(link).where(where).limit(limit);
    return rows.map((row) => row.id);
  }

  async function softDeleteWhere(at: Date, where: SQL | undefined): Promise<number> {
    const deleted = await exec
      .update(link)
      .set({ deletedAt: at })
      .where(where)
      .returning({ id: link.id });
    return deleted.length;
  }

  return {
    async insert(workspaceId, value) {
      const [inserted] = await exec
        .insert(link)
        .values(toValues(workspaceId, value))
        .onConflictDoNothing({ target: LIVE_KEY, where: isNull(link.deletedAt) })
        .returning();
      if (inserted) return { link: toLink(inserted), created: true };

      const existing = await findLive(workspaceId, value);
      if (!existing) throw new Error("link conflicted but no live link matches it");
      return { link: toLink(existing), created: false };
    },

    async findById(workspaceId, linkId) {
      if (!storedLinkId.safeParse(linkId).success) return null;
      const [row] = await exec
        .select()
        .from(link)
        .where(live(workspaceId, eq(link.id, linkId)));
      return row ? toLink(row) : null;
    },

    async replaceMentions(workspaceId, from, entries, actor) {
      const rows = await exec
        .select()
        .from(link)
        .where(live(workspaceId, isAt(ENDS.from, from), eq(link.origin, MENTION_ORIGIN)));
      const plan = planMentions(rows.map(toLink), entries);

      if (plan.remove.length) {
        const removedIds = plan.remove.map((removed) => removed.id);
        await softDeleteWhere(new Date(), inArray(link.id, removedIds));
      }
      if (plan.add.length) {
        const values = plan.add.map((entry) =>
          toValues(workspaceId, { from, ...entry, origin: MENTION_ORIGIN, createdBy: actor }),
        );
        await exec.insert(link).values(values);
      }
      for (const change of plan.update) {
        await exec
          .update(link)
          .set({ toVersion: change.to.version ?? null })
          .where(live(workspaceId, eq(link.id, change.link.id)));
      }

      return {
        added: plan.add.map((entry) => entry.to),
        removed: plan.remove.map((removed) => removed.to),
        updated: plan.update.map((change) => change.to),
      };
    },

    async softDelete(workspaceId, linkId, at) {
      if (!storedLinkId.safeParse(linkId).success) return false;
      const deleted = await softDeleteWhere(at, live(workspaceId, eq(link.id, linkId)));
      return deleted > 0;
    },

    softDeleteManualFrom(workspaceId, from, at) {
      return softDeleteWhere(
        at,
        live(workspaceId, outgoingFrom(from), eq(link.origin, MANUAL_ORIGIN)),
      );
    },

    async setTargetState(workspaceId, target, state) {
      const changed = await exec
        .update(link)
        .set({ targetState: state })
        .where(live(workspaceId, isAt(ENDS.to, target), ne(link.targetState, state)))
        .returning({ id: link.id });
      return changed.length;
    },

    async deleteBatchFromApp(workspaceId, app, limit) {
      const batch = await idsWhere(
        and(eq(link.workspaceId, workspaceId), eq(link.fromApp, app)),
        limit,
      );
      if (!batch.length) return 0;
      const deleted = await exec
        .delete(link)
        .where(and(eq(link.workspaceId, workspaceId), inArray(link.id, batch)))
        .returning({ id: link.id });
      return deleted.length;
    },

    async tombstoneBatchToApp(workspaceId, app, limit) {
      const batch = await idsWhere(
        live(
          workspaceId,
          eq(link.toApp, app),
          ne(link.fromApp, app),
          ne(link.targetState, DELETED_TARGET),
        ),
        limit,
      );
      if (!batch.length) return 0;
      const changed = await exec
        .update(link)
        .set({ targetState: DELETED_TARGET })
        .where(and(eq(link.workspaceId, workspaceId), inArray(link.id, batch)))
        .returning({ id: link.id });
      return changed.length;
    },

    async list(workspaceId, query) {
      const kinds = query.kinds?.length ? inArray(link.kind, [...query.kinds]) : undefined;
      const after = query.cursor
        ? keysetSeek(link.createdAt, link.id, query.cursor, LINK_ORDER)
        : undefined;
      const where = live(workspaceId, anchoredBy(query), kinds, after);

      const page = await fetchKeysetPage(
        (limit) =>
          exec
            .select()
            .from(link)
            .where(where)
            .orderBy(...keysetOrderBy(link.createdAt, link.id, LINK_ORDER))
            .limit(limit),
        query.limit,
        (last) => options.cursors.encode({ sortValue: last.createdAt.toISOString(), id: last.id }),
      );
      const items = page.items.map((row) => asListed(query, toLink(row)));
      return { ...page, items };
    },

    async wouldCycle(workspaceId, from, to, kind, maxDepth) {
      const rows = await exec.execute<{ cycle: boolean }>(sql`
        with recursive reach (app, kind, id, depth) as (
          select ${to.app}::text, ${to.kind}::text, ${to.id}::text, 0
          union
          select ${link.toApp}, ${link.toKind}, ${link.toId}, reach.depth + 1
          from ${link}
          join reach on (${link.fromApp}, ${link.fromKind}, ${link.fromId}) = (reach.app, reach.kind, reach.id)
          where ${live(workspaceId, eq(link.kind, kind))} and reach.depth <= ${maxDepth}
        )
        select exists (
          select 1 from reach
          where (app, kind, id) = (${from.app}, ${from.kind}, ${from.id}) or depth > ${maxDepth}
        ) as cycle`);
      return rows[0]?.cycle === true;
    },

    countOutgoing(workspaceId, from, kind) {
      return exec.$count(link, live(workspaceId, outgoingFrom(from), eq(link.kind, kind)));
    },
  };
}
