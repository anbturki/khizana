import { type HostDbExecutor, page, pageVersion, space, spacePin } from "@khizana/db/host";
import {
  isMiniAppAccent,
  type MiniAppAccent,
  storedAgentIdentitySchema,
} from "@khizana/shared/host";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  notInArray,
  sql,
} from "drizzle-orm";
import type { PageKindRegistry } from "../application/page-kinds/page-kind-port";
import { kindAdapter } from "../application/page-kinds/resolve-kind";
import type {
  PageHead,
  PageNode,
  PageRepository,
  StoredPage,
  StoredSpace,
} from "../application/page-store";

const versionColumns = {
  pageId: pageVersion.pageId,
  version: pageVersion.version,
  actorId: pageVersion.actorId,
  agent: pageVersion.agent,
  createdAt: pageVersion.createdAt,
};

function readVersionAgent<T extends { readonly agent: unknown }>(row: T) {
  return { ...row, agent: storedAgentIdentitySchema.parse(row.agent) };
}

function readAuthorship<
  T extends { readonly createdAgent: unknown; readonly updatedAgent: unknown },
>(row: T) {
  return {
    ...row,
    createdAgent: storedAgentIdentitySchema.parse(row.createdAgent),
    updatedAgent: storedAgentIdentitySchema.parse(row.updatedAgent),
  };
}

function versionsOf(workspaceId: string, pageId: string) {
  return and(eq(pageVersion.workspaceId, workspaceId), eq(pageVersion.pageId, pageId));
}

const nodeColumns = {
  id: page.id,
  spaceId: page.spaceId,
  parentId: page.parentId,
  position: page.position,
  title: page.title,
  icon: page.icon,
  kind: page.kind,
  deletedAt: page.deletedAt,
  createdBy: page.createdBy,
  updatedBy: page.updatedBy,
  createdAgent: page.createdAgent,
  updatedAgent: page.updatedAgent,
  createdAt: page.createdAt,
  updatedAt: page.updatedAt,
};

const headColumns = {
  id: page.id,
  title: page.title,
  kind: page.kind,
  deletedAt: page.deletedAt,
  docVersion: page.docVersion,
};

function pageMatch(workspaceId: string, id: string) {
  return and(eq(page.workspaceId, workspaceId), eq(page.id, id));
}

function spaceMatch(workspaceId: string, id: string) {
  return and(eq(space.workspaceId, workspaceId), eq(space.id, id));
}

function accentOf(value: string): MiniAppAccent {
  if (!isMiniAppAccent(value)) throw new Error(`space row holds an unknown accent: ${value}`);
  return value;
}

function toSpace(row: typeof space.$inferSelect): StoredSpace {
  return { ...row, accent: accentOf(row.accent) };
}

export function createDrizzlePages(exec: HostDbExecutor, kinds: PageKindRegistry): PageRepository {
  function toPage(row: typeof page.$inferSelect): StoredPage {
    return { ...readAuthorship(row), doc: kindAdapter(kinds, row.kind).readStored(row.doc) };
  }

  return {
    async findPage(workspaceId, id) {
      const [row] = await exec.select().from(page).where(pageMatch(workspaceId, id)).limit(1);
      return row ? toPage(row) : null;
    },

    // One statement per row, in id order: Postgres does not promise that a single SELECT ... FOR
    // UPDATE takes its row locks in ORDER BY order, and a consistent order is what keeps two
    // transactions from deadlocking (postgresql.org/docs/current/explicit-locking.html, 13.3.6).
    async lockSpaces(workspaceId, spaceIds) {
      for (const spaceId of [...spaceIds].sort()) {
        await exec
          .select({ id: space.id })
          .from(space)
          .where(spaceMatch(workspaceId, spaceId))
          .for("update");
      }
    },

    async findNodes(workspaceId, ids): Promise<readonly PageNode[]> {
      if (ids.length === 0) return [];
      const rows = await exec
        .select(nodeColumns)
        .from(page)
        .where(and(eq(page.workspaceId, workspaceId), inArray(page.id, [...ids])));
      return rows.map(readAuthorship);
    },

    async findHeads(workspaceId, ids): Promise<readonly PageHead[]> {
      if (ids.length === 0) return [];
      return exec
        .select(headColumns)
        .from(page)
        .where(and(eq(page.workspaceId, workspaceId), inArray(page.id, [...ids])));
    },

    async clearLandingPages(workspaceId, pageIds) {
      if (pageIds.length === 0) return;
      await exec
        .update(space)
        .set({ landingPageId: null })
        .where(and(eq(space.workspaceId, workspaceId), inArray(space.landingPageId, [...pageIds])));
    },

    async listPins(workspaceId, memberId) {
      const rows = await exec
        .select({ spaceId: spacePin.spaceId })
        .from(spacePin)
        .where(and(eq(spacePin.workspaceId, workspaceId), eq(spacePin.memberId, memberId)))
        .orderBy(asc(spacePin.position));
      return rows.map((row) => row.spaceId);
    },

    // An upsert, not delete then insert, so two replaces racing for one member never collide on
    // the primary key; the last one to commit decides the order.
    async replacePins(workspaceId, memberId, spaceIds) {
      const member = and(eq(spacePin.workspaceId, workspaceId), eq(spacePin.memberId, memberId));
      const dropped =
        spaceIds.length === 0 ? member : and(member, notInArray(spacePin.spaceId, [...spaceIds]));
      await exec.delete(spacePin).where(dropped);
      if (spaceIds.length === 0) return;
      await exec
        .insert(spacePin)
        .values(spaceIds.map((spaceId, position) => ({ workspaceId, memberId, spaceId, position })))
        .onConflictDoUpdate({
          target: [spacePin.workspaceId, spacePin.memberId, spacePin.spaceId],
          set: { position: sql`excluded.position`, updatedAt: new Date() },
        });
    },

    async listVersions(workspaceId, pageId) {
      const rows = await exec
        .select(versionColumns)
        .from(pageVersion)
        .where(versionsOf(workspaceId, pageId))
        .orderBy(desc(pageVersion.version));
      return rows.map(readVersionAgent);
    },

    async findVersion(workspaceId, pageId, version) {
      const [row] = await exec
        .select({ ...versionColumns, doc: pageVersion.doc, kind: page.kind })
        .from(pageVersion)
        .innerJoin(page, and(eq(page.workspaceId, workspaceId), eq(page.id, pageVersion.pageId)))
        .where(and(versionsOf(workspaceId, pageId), eq(pageVersion.version, version)))
        .limit(1);
      if (!row) return null;
      const { kind, doc, ...stored } = row;
      return { ...readVersionAgent(stored), doc: kindAdapter(kinds, kind).readStored(doc) };
    },

    async insertVersion(version) {
      await exec.insert(pageVersion).values(version);
    },

    async deleteVersion(workspaceId, pageId, version) {
      await exec
        .delete(pageVersion)
        .where(and(versionsOf(workspaceId, pageId), eq(pageVersion.version, version)));
    },

    async thinVersions(workspaceId, pageId, keep) {
      const [oldestKept] = await exec
        .select({ version: pageVersion.version })
        .from(pageVersion)
        .where(versionsOf(workspaceId, pageId))
        .orderBy(desc(pageVersion.version))
        .offset(keep - 1)
        .limit(1);
      if (oldestKept === undefined) return;
      await exec
        .delete(pageVersion)
        .where(and(versionsOf(workspaceId, pageId), lt(pageVersion.version, oldestKept.version)));
    },

    async listTree(workspaceId, spaceId): Promise<readonly PageNode[]> {
      const rows = await exec
        .select(nodeColumns)
        .from(page)
        .where(and(eq(page.workspaceId, workspaceId), eq(page.spaceId, spaceId)))
        .orderBy(sql`${page.parentId} asc nulls first`, asc(page.position), asc(page.id));
      return rows.map(readAuthorship);
    },

    async findPages(workspaceId, ids) {
      if (ids.length === 0) return [];
      const rows = await exec
        .select()
        .from(page)
        .where(and(eq(page.workspaceId, workspaceId), inArray(page.id, [...ids])));
      return rows.map(toPage);
    },

    async listArchived(workspaceId, limit): Promise<readonly PageNode[]> {
      const rows = await exec
        .select(nodeColumns)
        .from(page)
        .where(and(eq(page.workspaceId, workspaceId), isNotNull(page.deletedAt)))
        .orderBy(desc(page.deletedAt), asc(page.id))
        .limit(limit);
      return rows.map(readAuthorship);
    },

    async countLive(workspaceId) {
      const [row] = await exec
        .select({ total: count() })
        .from(page)
        .where(and(eq(page.workspaceId, workspaceId), isNull(page.deletedAt)));
      return row?.total ?? 0;
    },

    async insertPage(newPage) {
      const [row] = await exec
        .insert(page)
        .values({ ...newPage, updatedBy: newPage.createdBy, updatedAgent: newPage.createdAgent })
        .returning();
      if (!row) throw new Error("page insert returned no row");
      return toPage(row);
    },

    async updatePage(workspaceId, id, patch) {
      const { doc } = patch;
      const versionMatch =
        doc === undefined ? undefined : eq(page.docVersion, doc.expectedDocVersion);
      const [row] = await exec
        .update(page)
        .set({
          title: patch.title,
          icon: patch.icon,
          doc: doc?.body,
          docVersion: doc === undefined ? undefined : doc.expectedDocVersion + 1,
          updatedBy: patch.updatedBy,
          updatedAgent: patch.updatedAgent,
          updatedAt: patch.updatedAt,
        })
        .where(and(pageMatch(workspaceId, id), versionMatch))
        .returning();
      return row ? toPage(row) : null;
    },

    async place(workspaceId, placements) {
      for (const { id, spaceId, parentId, position } of placements) {
        await exec
          .update(page)
          .set({ spaceId, parentId, position })
          .where(pageMatch(workspaceId, id));
      }
    },

    async setDeletedAt(workspaceId, ids, deletedAt) {
      if (ids.length === 0) return;
      await exec
        .update(page)
        .set({ deletedAt })
        .where(and(eq(page.workspaceId, workspaceId), inArray(page.id, [...ids])));
    },

    async findSpace(workspaceId, id) {
      const [row] = await exec.select().from(space).where(spaceMatch(workspaceId, id)).limit(1);
      return row ? toSpace(row) : null;
    },

    async listLiveSpaces(workspaceId) {
      const rows = await exec
        .select({ space })
        .from(space)
        .innerJoin(
          page,
          and(eq(page.workspaceId, space.workspaceId), eq(page.id, space.rootPageId)),
        )
        .where(and(eq(space.workspaceId, workspaceId), isNull(page.deletedAt)))
        .orderBy(asc(space.createdAt), asc(space.id));
      return rows.map((row) => toSpace(row.space));
    },

    async insertSpace(newSpace) {
      const [row] = await exec.insert(space).values(newSpace).returning();
      if (!row) throw new Error("space insert returned no row");
      return toSpace(row);
    },

    async updateSpace(workspaceId, id, patch, updatedAt) {
      const [row] = await exec
        .update(space)
        .set({ ...patch, updatedAt })
        .where(spaceMatch(workspaceId, id))
        .returning();
      return row ? toSpace(row) : null;
    },
  };
}
