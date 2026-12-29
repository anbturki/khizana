import type {
  PageNode,
  PageRepository,
  StoredPage,
  StoredSpace,
  StoredVersion,
  VersionInfo,
} from "../application/page-store";

const INITIAL_DOC_VERSION = 1;

function key(workspaceId: string, id: string): string {
  return JSON.stringify([workspaceId, id]);
}

function toNode(page: StoredPage): PageNode {
  const { id, spaceId, parentId, position, title, icon, kind, deletedAt } = page;
  const { createdBy, updatedBy, createdAgent, updatedAgent, createdAt, updatedAt } = page;
  return {
    id,
    spaceId,
    parentId,
    position,
    title,
    icon,
    kind,
    deletedAt,
    createdBy,
    updatedBy,
    createdAgent,
    updatedAgent,
    createdAt,
    updatedAt,
  };
}

function byTreeOrder(a: PageNode, b: PageNode): number {
  const parentOrder = (a.parentId ?? "").localeCompare(b.parentId ?? "");
  return parentOrder || a.position - b.position || a.id.localeCompare(b.id);
}

export interface MemoryPages extends PageRepository {
  /** Every lock taken, in order: one list of space ids per call. */
  readonly locks: readonly (readonly string[])[];
}

export function createMemoryPages(now: () => Date = () => new Date()): MemoryPages {
  const pages = new Map<string, StoredPage>();
  const spaces = new Map<string, StoredSpace>();
  const pins = new Map<string, readonly string[]>();
  const versions = new Map<string, StoredVersion[]>();
  const locks: string[][] = [];

  function versionsOf(workspaceId: string, pageId: string): StoredVersion[] {
    return versions.get(key(workspaceId, pageId)) ?? [];
  }

  function newestFirst(list: readonly StoredVersion[]): StoredVersion[] {
    return [...list].sort((a, b) => b.version - a.version);
  }

  function info({ pageId, version, actorId, agent, createdAt }: StoredVersion): VersionInfo {
    return { pageId, version, actorId, agent, createdAt };
  }

  function pagesOf(workspaceId: string): StoredPage[] {
    return [...pages.values()].filter((page) => page.workspaceId === workspaceId);
  }

  return {
    locks,

    async lockSpaces(_workspaceId, spaceIds) {
      locks.push([...spaceIds]);
    },

    async findPage(workspaceId, id) {
      return pages.get(key(workspaceId, id)) ?? null;
    },

    async findNodes(workspaceId, ids) {
      return ids.flatMap((id) => {
        const page = pages.get(key(workspaceId, id));
        return page === undefined ? [] : [toNode(page)];
      });
    },

    async listTree(workspaceId, spaceId) {
      return pagesOf(workspaceId)
        .filter((page) => page.spaceId === spaceId)
        .map(toNode)
        .sort(byTreeOrder);
    },

    async findHeads(workspaceId, ids) {
      return ids.flatMap((id) => {
        const stored = pages.get(key(workspaceId, id));
        if (stored === undefined) return [];
        const { title, kind, deletedAt, docVersion } = stored;
        return [{ id, title, kind, deletedAt, docVersion }];
      });
    },

    async findPages(workspaceId, ids) {
      return ids.flatMap((id) => {
        const stored = pages.get(key(workspaceId, id));
        return stored === undefined ? [] : [stored];
      });
    },

    async listArchived(workspaceId, limit) {
      return pagesOf(workspaceId)
        .filter((page) => page.deletedAt !== null)
        .map(toNode)
        .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0))
        .slice(0, limit);
    },

    async countLive(workspaceId) {
      return pagesOf(workspaceId).filter((page) => page.deletedAt === null).length;
    },

    async insertPage(page) {
      const at = now();
      const stored: StoredPage = {
        ...page,
        docVersion: INITIAL_DOC_VERSION,
        updatedBy: page.createdBy,
        updatedAgent: page.createdAgent,
        deletedAt: null,
        createdAt: at,
        updatedAt: at,
      };
      pages.set(key(page.workspaceId, page.id), stored);
      return stored;
    },

    async updatePage(workspaceId, id, patch) {
      const current = pages.get(key(workspaceId, id));
      if (current === undefined) return null;
      const { doc } = patch;
      if (doc !== undefined && doc.expectedDocVersion !== current.docVersion) return null;
      const updated: StoredPage = {
        ...current,
        title: patch.title ?? current.title,
        icon: patch.icon === undefined ? current.icon : patch.icon,
        doc: doc?.body ?? current.doc,
        docVersion: doc === undefined ? current.docVersion : current.docVersion + 1,
        updatedBy: patch.updatedBy,
        updatedAgent: patch.updatedAgent,
        updatedAt: patch.updatedAt,
      };
      pages.set(key(workspaceId, id), updated);
      return updated;
    },

    async place(workspaceId, placements) {
      for (const { id, spaceId, parentId, position } of placements) {
        const current = pages.get(key(workspaceId, id));
        if (current === undefined) continue;
        pages.set(key(workspaceId, id), { ...current, spaceId, parentId, position });
      }
    },

    async setDeletedAt(workspaceId, ids, deletedAt) {
      for (const id of ids) {
        const current = pages.get(key(workspaceId, id));
        if (current !== undefined) pages.set(key(workspaceId, id), { ...current, deletedAt });
      }
    },

    async findSpace(workspaceId, id) {
      return spaces.get(key(workspaceId, id)) ?? null;
    },

    async listLiveSpaces(workspaceId) {
      return [...spaces.values()]
        .filter((space) => space.workspaceId === workspaceId)
        .filter((space) => pages.get(key(workspaceId, space.rootPageId))?.deletedAt === null)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
    },

    async insertSpace(space) {
      const at = now();
      const stored: StoredSpace = { ...space, landingPageId: null, createdAt: at, updatedAt: at };
      spaces.set(key(space.workspaceId, space.id), stored);
      return stored;
    },

    async updateSpace(workspaceId, id, patch, updatedAt) {
      const current = spaces.get(key(workspaceId, id));
      if (current === undefined) return null;
      const updated: StoredSpace = {
        ...current,
        name: patch.name ?? current.name,
        icon: patch.icon === undefined ? current.icon : patch.icon,
        accent: patch.accent ?? current.accent,
        landingPageId:
          patch.landingPageId === undefined ? current.landingPageId : patch.landingPageId,
        updatedAt,
      };
      spaces.set(key(workspaceId, id), updated);
      return updated;
    },

    async clearLandingPages(workspaceId, pageIds) {
      for (const [spaceKey, stored] of spaces) {
        const opensOnOne = stored.landingPageId !== null && pageIds.includes(stored.landingPageId);
        if (stored.workspaceId === workspaceId && opensOnOne) {
          spaces.set(spaceKey, { ...stored, landingPageId: null });
        }
      }
    },

    async listPins(workspaceId, memberId) {
      return pins.get(key(workspaceId, memberId)) ?? [];
    },

    async replacePins(workspaceId, memberId, spaceIds) {
      pins.set(key(workspaceId, memberId), [...spaceIds]);
    },

    async listVersions(workspaceId, pageId) {
      return newestFirst(versionsOf(workspaceId, pageId)).map(info);
    },

    async findVersion(workspaceId, pageId, version) {
      return versionsOf(workspaceId, pageId).find((entry) => entry.version === version) ?? null;
    },

    async insertVersion({ workspaceId, ...version }) {
      versions.set(key(workspaceId, version.pageId), [
        ...versionsOf(workspaceId, version.pageId),
        version,
      ]);
    },

    async deleteVersion(workspaceId, pageId, version) {
      const kept = versionsOf(workspaceId, pageId).filter((entry) => entry.version !== version);
      versions.set(key(workspaceId, pageId), kept);
    },

    async thinVersions(workspaceId, pageId, keep) {
      versions.set(
        key(workspaceId, pageId),
        newestFirst(versionsOf(workspaceId, pageId)).slice(0, keep),
      );
    },
  };
}
