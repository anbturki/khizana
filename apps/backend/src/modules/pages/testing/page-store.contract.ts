import { describe, expect, test } from "bun:test";
import {
  AGENT_CLIENT_KINDS,
  type AgentIdentity,
  DEFAULT_PAGE_KIND,
  emptyPageDoc,
  type PageDoc,
} from "@khizana/shared/host";
import type { NewPage, PageRepository } from "../application/page-store";

export interface PageStoreHarness {
  readonly pages: PageRepository;
  /** A fresh workspace id the adapter may write to. */
  workspace(): Promise<string>;
  /** A fresh member id a pin may name. */
  member(): Promise<string>;
}

export type WithPageStore = (work: (harness: PageStoreHarness) => Promise<void>) => Promise<void>;

const AUTHOR = "user-alice";
const [, CLAUDE_CODE] = AGENT_CLIENT_KINDS;
const AGENT: AgentIdentity = { kind: CLAUDE_CODE, name: "claude-code", version: "2.1.0" };
const ARCHIVED_AT = new Date("2026-11-09T10:00:00.000Z");
const EDITED_AT = new Date("2026-11-09T11:00:00.000Z");
const BODY: PageDoc = {
  type: "doc",
  content: [{ type: "paragraph", attrs: { id: "b1" }, content: [{ type: "text", text: "hi" }] }],
};

interface SpaceFixture {
  readonly spaceId: string;
  readonly rootId: string;
}

async function seedSpace(pages: PageRepository, workspaceId: string): Promise<SpaceFixture> {
  const spaceId = crypto.randomUUID();
  const rootId = crypto.randomUUID();
  await pages.insertSpace({
    id: spaceId,
    workspaceId,
    rootPageId: rootId,
    name: "Notes",
    icon: null,
    accent: "teal",
    ownerApp: null,
  });
  await pages.insertPage(pageRow(workspaceId, spaceId, null, { id: rootId, position: 0 }));
  return { spaceId, rootId };
}

function pageRow(
  workspaceId: string,
  spaceId: string,
  parentId: string | null,
  overrides: Partial<NewPage> = {},
): NewPage {
  return {
    id: crypto.randomUUID(),
    workspaceId,
    spaceId,
    parentId,
    position: 0,
    title: "Page",
    icon: null,
    kind: DEFAULT_PAGE_KIND,
    doc: emptyPageDoc(),
    createdBy: AUTHOR,
    createdAgent: null,
    ...overrides,
  };
}

export function describePageStoreContract(name: string, withStore: WithPageStore) {
  describe(`${name} page store contract`, () => {
    test("a space and its root page read back; another workspace sees neither", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const other = await workspace();
        const { spaceId, rootId } = await seedSpace(pages, ws);
        const root = await pages.findPage(ws, rootId);
        expect(root).toMatchObject({ spaceId, parentId: null, docVersion: 1, deletedAt: null });
        expect(root?.doc).toEqual(emptyPageDoc());
        expect(root?.updatedBy).toBe(AUTHOR);
        expect(await pages.findSpace(ws, spaceId)).toMatchObject({ rootPageId: rootId });
        expect(await pages.findPage(other, rootId)).toBeNull();
        expect(await pages.findSpace(other, spaceId)).toBeNull();
        expect(await pages.listTree(other, spaceId)).toEqual([]);
        expect(await pages.updatePage(other, rootId, { title: "x", ...stamp() })).toBeNull();
        expect(await pages.updateSpace(other, spaceId, { name: "x" }, EDITED_AT)).toBeNull();
      });
    });

    test("listTree holds every page of the space, root first and siblings by position", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const { spaceId, rootId } = await seedSpace(pages, ws);
        const second = await pages.insertPage(pageRow(ws, spaceId, rootId, { position: 1 }));
        const first = await pages.insertPage(pageRow(ws, spaceId, rootId, { position: 0 }));
        const tree = await pages.listTree(ws, spaceId);
        expect(tree.map((node) => node.id)).toEqual([rootId, first.id, second.id]);
        expect(tree[0]).not.toHaveProperty("doc");
      });
    });

    test("a doc write bumps the version once; a stale version loses", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const { spaceId, rootId } = await seedSpace(pages, ws);
        const write = (expectedDocVersion: number) =>
          pages.updatePage(ws, rootId, {
            doc: { body: BODY, expectedDocVersion },
            ...stamp(),
            updatedAgent: AGENT,
          });
        const updated = await write(1);
        expect(updated).toMatchObject({ docVersion: 2, doc: BODY, updatedBy: "user-bob" });
        expect((await pages.findPage(ws, rootId))?.updatedAgent).toEqual(AGENT);
        expect((await pages.listTree(ws, spaceId))[0]?.updatedAgent).toEqual(AGENT);
        expect(await write(1)).toBeNull();
        expect((await pages.findPage(ws, rootId))?.docVersion).toBe(2);
      });
    });

    test("a title or icon write keeps the doc version; null clears the icon", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const { rootId } = await seedSpace(pages, ws);
        await pages.updatePage(ws, rootId, { title: "Renamed", icon: "📓", ...stamp() });
        const cleared = await pages.updatePage(ws, rootId, { icon: null, ...stamp() });
        expect(cleared).toMatchObject({ title: "Renamed", icon: null, docVersion: 1 });
      });
    });

    test("place moves pages; setDeletedAt archives and restores; counts follow", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const { spaceId, rootId } = await seedSpace(pages, ws);
        const target = await seedSpace(pages, ws);
        const child = await pages.insertPage(pageRow(ws, spaceId, rootId));
        await pages.place(ws, [
          { id: child.id, spaceId: target.spaceId, parentId: target.rootId, position: 3 },
        ]);
        expect(await pages.findPage(ws, child.id)).toMatchObject({
          spaceId: target.spaceId,
          parentId: target.rootId,
          position: 3,
        });
        expect(await pages.countLive(ws)).toBe(3);
        await pages.setDeletedAt(ws, [child.id, rootId], ARCHIVED_AT);
        expect(await pages.countLive(ws)).toBe(1);
        expect((await pages.listArchived(ws, 10)).map((node) => node.id).sort()).toEqual(
          [child.id, rootId].sort(),
        );
        expect(await pages.listArchived(ws, 1)).toHaveLength(1);
        expect(
          (await pages.findPages(ws, [child.id, crypto.randomUUID()])).map((p) => p.id),
        ).toEqual([child.id]);
        expect((await pages.listLiveSpaces(ws)).map((s) => s.id)).toEqual([target.spaceId]);
        await pages.setDeletedAt(ws, [rootId], null);
        expect(await pages.countLive(ws)).toBe(2);
      });
    });

    test("pins are per member and workspace, in the order last given", async () => {
      await withStore(async ({ pages, workspace, member }) => {
        const ws = await workspace();
        const other = await workspace();
        const [alice, bob] = [await member(), await member()];
        const first = await seedSpace(pages, ws);
        const second = await seedSpace(pages, ws);
        await pages.replacePins(ws, alice, [second.spaceId, first.spaceId]);
        expect(await pages.listPins(ws, alice)).toEqual([second.spaceId, first.spaceId]);
        expect(await pages.listPins(ws, bob)).toEqual([]);
        expect(await pages.listPins(other, alice)).toEqual([]);
        await pages.replacePins(ws, alice, [first.spaceId]);
        expect(await pages.listPins(ws, alice)).toEqual([first.spaceId]);
      });
    });

    test("findNodes reads the named pages of this workspace only", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const other = await workspace();
        const { rootId } = await seedSpace(pages, ws);
        expect((await pages.findNodes(ws, [rootId, crypto.randomUUID()])).map((n) => n.id)).toEqual(
          [rootId],
        );
        expect(await pages.findNodes(other, [rootId])).toEqual([]);
      });
    });

    test("updateSpace sets and clears the landing page", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const { spaceId, rootId } = await seedSpace(pages, ws);
        expect(
          await pages.updateSpace(ws, spaceId, { landingPageId: rootId }, EDITED_AT),
        ).toMatchObject({
          landingPageId: rootId,
        });
        const cleared = await pages.updateSpace(ws, spaceId, { landingPageId: null }, EDITED_AT);
        expect(cleared?.landingPageId).toBeNull();
        await pages.updateSpace(ws, spaceId, { landingPageId: rootId }, EDITED_AT);
        await pages.clearLandingPages(ws, [crypto.randomUUID()]);
        expect((await pages.findSpace(ws, spaceId))?.landingPageId).toBe(rootId);
        await pages.clearLandingPages(ws, [rootId]);
        expect((await pages.findSpace(ws, spaceId))?.landingPageId).toBeNull();
      });
    });

    test("versions list newest first, read back by number, delete and thin to the newest", async () => {
      await withStore(async ({ pages, workspace, member }) => {
        const ws = await workspace();
        const other = await workspace();
        const actorId = await member();
        const { rootId } = await seedSpace(pages, ws);
        for (const version of [1, 2, 3, 4]) {
          await pages.insertVersion({
            workspaceId: ws,
            pageId: rootId,
            version,
            doc: version === 4 ? BODY : emptyPageDoc(),
            actorId,
            agent: version === 4 ? AGENT : null,
            createdAt: new Date(ARCHIVED_AT.getTime() + version),
          });
        }
        expect((await pages.listVersions(ws, rootId)).map((v) => v.version)).toEqual([4, 3, 2, 1]);
        expect((await pages.findVersion(ws, rootId, 4))?.doc).toEqual(BODY);
        expect((await pages.listVersions(ws, rootId))[0]?.agent).toEqual(AGENT);
        expect(await pages.findVersion(other, rootId, 4)).toBeNull();
        expect(await pages.listVersions(other, rootId)).toEqual([]);
        await pages.deleteVersion(ws, rootId, 3);
        await pages.thinVersions(ws, rootId, 2);
        expect((await pages.listVersions(ws, rootId)).map((v) => v.version)).toEqual([4, 2]);
      });
    });

    test("updateSpace changes only the given fields", async () => {
      await withStore(async ({ pages, workspace }) => {
        const ws = await workspace();
        const { spaceId } = await seedSpace(pages, ws);
        const updated = await pages.updateSpace(
          ws,
          spaceId,
          { accent: "rose", icon: "🌹" },
          EDITED_AT,
        );
        expect(updated).toMatchObject({ name: "Notes", accent: "rose", icon: "🌹" });
      });
    });
  });
}

function stamp() {
  return { updatedBy: "user-bob", updatedAgent: null, updatedAt: EDITED_AT };
}
