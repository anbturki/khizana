import { describe, expect, test } from "bun:test";
import type { KeysetCursor } from "@anbase/db";
import type { MentionEntry } from "@khizana/host-sdk";
import {
  type AppLinkKind,
  type LinkKind,
  type LinkOrigin,
  type ResourceRef,
  SYMMETRIC_LINK_KINDS,
} from "@khizana/shared/host";
import type {
  IncomingLinkQuery,
  Link,
  LinkRepository,
  NewLink,
  OutgoingLinkQuery,
} from "./link-repository";

export interface LinkRepositoryHarness {
  readonly links: LinkRepository;
  readonly decodeCursor: (raw: string) => KeysetCursor<string> | null;
  /** Two fresh workspaces the adapter may write to. */
  workspaces(): Promise<{ readonly a: string; readonly b: string }>;
}

const SYMMETRIC_APP_KIND = "fixture.pairs" satisfies AppLinkKind;
/** The harness must build its repository with exactly these symmetric kinds. */
export const CONTRACT_SYMMETRIC_KINDS: readonly LinkKind[] = [
  ...SYMMETRIC_LINK_KINDS,
  SYMMETRIC_APP_KIND,
];

export type WithLinkRepository = (
  work: (harness: LinkRepositoryHarness) => Promise<void>,
) => Promise<void>;

const APP = "fixture";
const OTHER_APP = "other";
const KIND = "probe";
const ACTOR = "user-contract";
const MAX_DEPTH = 3;
const PAGE_SIZE = 3;
const PAGED_LINKS = 7;
const NO_MENTION_CHANGES = { added: [], removed: [], updated: [] };

function ref(id: string, app: string = APP): ResourceRef {
  return { app, kind: KIND, id };
}

function newLink(from: ResourceRef, to: ResourceRef, kind: LinkKind = "blocks"): NewLink {
  return { from, to, kind, origin: "manual" satisfies LinkOrigin, createdBy: ACTOR };
}

function mention(to: ResourceRef): MentionEntry {
  return { to, kind: "mentions" };
}

function outgoing(
  anchor: ResourceRef,
  overrides: Partial<Omit<OutgoingLinkQuery, "direction">> = {},
): OutgoingLinkQuery {
  return {
    anchor,
    direction: "outgoing",
    cursor: null,
    limit: PAGE_SIZE * PAGED_LINKS,
    ...overrides,
  };
}

function incoming(
  anchor: ResourceRef,
  overrides: Partial<Omit<IncomingLinkQuery, "direction">> = {},
): IncomingLinkQuery {
  return {
    anchor,
    direction: "incoming",
    accessibleApps: new Set([APP, OTHER_APP]),
    cursor: null,
    limit: PAGE_SIZE * PAGED_LINKS,
    ...overrides,
  };
}

function ids(links: readonly Link[]): string[] {
  return links.map((item) => item.id);
}

function refIds(refs: readonly ResourceRef[]): string[] {
  return refs.map((item) => item.id).sort();
}

async function chain(
  links: LinkRepository,
  workspaceId: string,
  refs: readonly ResourceRef[],
  kind: LinkKind,
): Promise<void> {
  for (let index = 1; index < refs.length; index += 1) {
    const from = refs[index - 1];
    const to = refs[index];
    if (from && to) await links.insert(workspaceId, newLink(from, to, kind));
  }
}

export function describeLinkRepositoryContract(name: string, withRepository: WithLinkRepository) {
  describe(`${name} link repository contract`, () => {
    describe("insert", () => {
      test("creates a live link and returns the same one when repeated", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const value = newLink(ref("a"), { ...ref("b"), version: "v1" });

          const first = await links.insert(a, value);
          const again = await links.insert(a, value);

          expect(first.created).toBe(true);
          expect(first.link).toMatchObject({ ...value, workspaceId: a, targetState: "live" });
          expect(again).toEqual({ link: first.link, created: false });
        });
      });

      test("keeps a manual and a mention link for the same pair apart", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const manual = await links.insert(a, newLink(ref("a"), ref("b"), "mentions"));
          const mentioned = await links.insert(a, {
            ...newLink(ref("a"), ref("b"), "mentions"),
            origin: "mention",
          });
          expect(mentioned.created).toBe(true);
          expect(mentioned.link.id).not.toBe(manual.link.id);
        });
      });

      test("creates a new link after the old one was soft deleted", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const value = newLink(ref("a"), ref("b"));
          const first = await links.insert(a, value);
          await links.softDelete(a, first.link.id, new Date());

          const recreated = await links.insert(a, value);

          expect(recreated.created).toBe(true);
          expect(recreated.link.id).not.toBe(first.link.id);
          expect(await links.findById(a, first.link.id)).toBeNull();
          expect(await links.findById(a, recreated.link.id)).toEqual(recreated.link);
        });
      });

      test("the same link in another workspace is a separate row", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const value = newLink(ref("a"), ref("b"));
          const inA = await links.insert(a, value);
          const inB = await links.insert(b, value);
          expect(inB.created).toBe(true);
          expect(inB.link.id).not.toBe(inA.link.id);
        });
      });
    });

    describe("findById and softDelete", () => {
      test("a link is found only in its own workspace", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const { link } = await links.insert(a, newLink(ref("a"), ref("b")));

          expect(await links.findById(a, link.id)).toEqual(link);
          expect(await links.findById(b, link.id)).toBeNull();
        });
      });

      test("an id that is not a stored id is not found", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          expect(await links.findById(a, "not-a-link")).toBeNull();
          expect(await links.findById(a, crypto.randomUUID())).toBeNull();
          expect(await links.softDelete(a, "not-a-link", new Date())).toBe(false);
        });
      });

      test("soft deletes once, and never from another workspace", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const { link } = await links.insert(a, newLink(ref("a"), ref("b")));

          expect(await links.softDelete(b, link.id, new Date())).toBe(false);
          expect(await links.findById(a, link.id)).toEqual(link);

          expect(await links.softDelete(a, link.id, new Date())).toBe(true);
          expect(await links.softDelete(a, link.id, new Date())).toBe(false);
          expect(await links.findById(a, link.id)).toBeNull();
        });
      });
    });

    describe("list", () => {
      test("lists outgoing links from the anchor and incoming links to it", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const out = await links.insert(a, newLink(ref("anchor"), ref("b")));
          const inc = await links.insert(a, newLink(ref("c"), ref("anchor")));
          await links.insert(a, newLink(ref("c"), ref("b")));

          const fromAnchor = await links.list(a, outgoing(ref("anchor")));
          const toAnchor = await links.list(a, incoming(ref("anchor")));

          expect(ids(fromAnchor.items)).toEqual([out.link.id]);
          expect(ids(toAnchor.items)).toEqual([inc.link.id]);
        });
      });

      test("outgoing returns links to every app, for the caller to render", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const anchor = ref("anchor");
          const inApp = await links.insert(a, newLink(anchor, ref("b")));
          const inOtherApp = await links.insert(a, newLink(anchor, ref("b", OTHER_APP)));

          const listed = await links.list(a, outgoing(anchor));

          expect(ids(listed.items).sort()).toEqual([inApp.link.id, inOtherApp.link.id].sort());
        });
      });

      test("incoming omits sources in apps the caller cannot access", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const anchor = ref("anchor");
          const visible = await links.insert(a, newLink(ref("c"), anchor));
          await links.insert(a, newLink(ref("c", OTHER_APP), anchor));

          const onlyApp = await links.list(a, incoming(anchor, { accessibleApps: new Set([APP]) }));
          const both = await links.list(a, incoming(anchor));
          const none = await links.list(a, incoming(anchor, { accessibleApps: new Set() }));

          expect(ids(onlyApp.items)).toEqual([visible.link.id]);
          expect(both.items).toHaveLength(2);
          expect(none.items).toEqual([]);
        });
      });

      test.each([
        ...CONTRACT_SYMMETRIC_KINDS,
      ])("a symmetric %s link is outgoing from either end, anchor first", async (kind) => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const [left, right] = [ref("left"), ref("right", OTHER_APP)];
          const { link } = await links.insert(a, newLink(left, right, kind));

          const fromLeft = await links.list(a, outgoing(left));
          const fromRight = await links.list(a, outgoing(right));

          expect(fromLeft.items).toEqual([link]);
          expect(fromRight.items).toEqual([{ ...link, from: right, to: left }]);
          expect((await links.list(a, incoming(left))).items).toEqual([]);
          expect((await links.list(a, incoming(right))).items).toEqual([]);
        });
      });

      test("a non-symmetric link is outgoing from its source only", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const [child, parent] = [ref("child"), ref("parent")];
          const { link } = await links.insert(a, newLink(child, parent, "parent"));

          expect((await links.list(a, outgoing(child))).items).toEqual([link]);
          expect((await links.list(a, outgoing(parent))).items).toEqual([]);
          expect((await links.list(a, incoming(parent))).items).toEqual([link]);
        });
      });

      test("filters by kind, and an empty kind list means every kind", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const anchor = ref("anchor");
          const parent = await links.insert(a, newLink(anchor, ref("b"), "parent"));
          await links.insert(a, newLink(anchor, ref("c"), "related"));

          const parents = await links.list(a, outgoing(anchor, { kinds: ["parent"] }));
          const all = await links.list(a, outgoing(anchor, { kinds: [] }));

          expect(ids(parents.items)).toEqual([parent.link.id]);
          expect(all.items).toHaveLength(2);
        });
      });

      test("omits soft-deleted links", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const anchor = ref("anchor");
          const { link } = await links.insert(a, newLink(anchor, ref("b")));
          await links.softDelete(a, link.id, new Date());
          expect((await links.list(a, outgoing(anchor))).items).toEqual([]);
        });
      });

      test("pages through links created in the same instant without gaps or repeats", async () => {
        await withRepository(async ({ links, decodeCursor, workspaces }) => {
          const { a } = await workspaces();
          const anchor = ref("anchor");
          const created: string[] = [];
          for (let index = 0; index < PAGED_LINKS; index += 1) {
            const { link } = await links.insert(a, newLink(anchor, ref(`b-${index}`)));
            created.push(link.id);
          }
          const everything = await links.list(a, outgoing(anchor));

          const seen: string[] = [];
          let cursor: KeysetCursor<string> | null = null;
          let pages = 0;
          do {
            const page = await links.list(a, outgoing(anchor, { cursor, limit: PAGE_SIZE }));
            seen.push(...ids(page.items));
            pages += 1;
            cursor = page.nextCursor === null ? null : decodeCursor(page.nextCursor);
            expect(page.hasMore).toBe(cursor !== null);
          } while (cursor !== null);

          expect(pages).toBe(Math.ceil(PAGED_LINKS / PAGE_SIZE));
          expect(seen).toEqual(ids(everything.items));
          expect([...seen].sort()).toEqual([...created].sort());
        });
      });

      test("never lists links of another workspace", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const anchor = ref("anchor");
          await links.insert(a, newLink(anchor, ref("b")));
          await links.insert(a, newLink(ref("c"), anchor));

          expect((await links.list(a, outgoing(anchor))).items).toHaveLength(1);
          expect((await links.list(b, outgoing(anchor))).items).toEqual([]);
          const incomingInB = await links.list(b, incoming(anchor));
          expect(incomingInB.items).toEqual([]);
        });
      });
    });

    describe("replaceMentions", () => {
      test("adds, keeps and removes mentions to match the entries", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const from = ref("doc");

          const first = await links.replaceMentions(
            a,
            from,
            [mention(ref("x")), mention(ref("y")), mention(ref("y"))],
            ACTOR,
          );
          const second = await links.replaceMentions(
            a,
            from,
            [mention(ref("y")), mention(ref("z"))],
            ACTOR,
          );
          const repeated = await links.replaceMentions(
            a,
            from,
            [mention(ref("y")), mention(ref("z"))],
            ACTOR,
          );

          expect(refIds(first.added)).toEqual(["x", "y"]);
          expect(first.removed).toEqual([]);
          expect(first.updated).toEqual([]);
          expect(refIds(second.added)).toEqual(["z"]);
          expect(refIds(second.removed)).toEqual(["x"]);
          expect(repeated).toEqual(NO_MENTION_CHANGES);
          const listed = await links.list(a, outgoing(from));
          expect(refIds(listed.items.map((item) => item.to))).toEqual(["y", "z"]);
          expect(listed.items.every((item) => item.origin === "mention")).toBe(true);
        });
      });

      test("updates the version of a kept mention on its one row", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const from = ref("doc");
          const unversioned = ref("x");
          const v1 = { ...unversioned, version: "v1" };
          const v2 = { ...unversioned, version: "v2" };
          await links.replaceMentions(a, from, [mention(v1)], ACTOR);
          const [before] = (await links.list(a, outgoing(from))).items;

          const toV2 = await links.replaceMentions(a, from, [mention(v2)], ACTOR);
          const [atV2, ...extra] = (await links.list(a, outgoing(from))).items;
          const toNone = await links.replaceMentions(a, from, [mention(unversioned)], ACTOR);
          const [atNone] = (await links.list(a, outgoing(from))).items;

          expect(toV2).toEqual({ added: [], removed: [], updated: [v2] });
          expect(extra).toEqual([]);
          expect(atV2).toMatchObject({ id: before?.id, to: v2 });
          expect(toNone).toEqual({ added: [], removed: [], updated: [unversioned] });
          expect(atNone?.id).toBe(before?.id);
          expect(atNone?.to.version).toBeUndefined();
        });
      });

      test("re-adds a mention that was removed earlier", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const from = ref("doc");
          await links.replaceMentions(a, from, [mention(ref("x"))], ACTOR);
          await links.replaceMentions(a, from, [], ACTOR);
          const readded = await links.replaceMentions(a, from, [mention(ref("x"))], ACTOR);

          expect(refIds(readded.added)).toEqual(["x"]);
          expect((await links.list(a, outgoing(from))).items).toHaveLength(1);
        });
      });

      test("leaves manual links from the same resource alone", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const from = ref("doc");
          const manual = await links.insert(a, newLink(from, ref("x"), "mentions"));
          await links.replaceMentions(a, from, [mention(ref("x"))], ACTOR);

          const cleared = await links.replaceMentions(a, from, [], ACTOR);

          expect(refIds(cleared.removed)).toEqual(["x"]);
          expect(ids((await links.list(a, outgoing(from))).items)).toEqual([manual.link.id]);
        });
      });

      test("never touches mentions in another workspace", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const from = ref("doc");
          await links.replaceMentions(a, from, [mention(ref("x"))], ACTOR);

          const inB = await links.replaceMentions(b, from, [], ACTOR);

          expect(inB).toEqual(NO_MENTION_CHANGES);
          expect((await links.list(a, outgoing(from))).items).toHaveLength(1);
        });
      });
    });

    describe("softDeleteManualFrom", () => {
      test("removes manual links from the resource only, in its own workspace", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const from = ref("doc");
          await links.insert(a, newLink(from, ref("x")));
          await links.insert(a, newLink(from, ref("y"), "parent"));
          await links.insert(b, newLink(from, ref("x")));
          const toFrom = await links.insert(a, newLink(ref("z"), from));
          await links.replaceMentions(a, from, [mention(ref("x"))], ACTOR);

          expect(await links.softDeleteManualFrom(a, from, new Date())).toBe(2);

          const left = await links.list(a, outgoing(from));
          expect(left.items.map((item) => item.origin)).toEqual(["mention"]);
          expect(await links.findById(a, toFrom.link.id)).not.toBeNull();
          expect((await links.list(b, outgoing(from))).items).toHaveLength(1);
        });
      });

      test.each([
        ...CONTRACT_SYMMETRIC_KINDS,
      ])("removes a symmetric %s link stored at either end", async (kind) => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const from = ref("doc");
          const storedFrom = await links.insert(a, newLink(from, ref("x"), kind));
          const storedTo = await links.insert(a, newLink(ref("y"), from, kind));

          expect(await links.softDeleteManualFrom(a, from, new Date())).toBe(2);

          expect(await links.findById(a, storedFrom.link.id)).toBeNull();
          expect(await links.findById(a, storedTo.link.id)).toBeNull();
        });
      });
    });

    describe("setTargetState", () => {
      test("tombstones and restores the links pointing at a target", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const target = ref("t");
          const pointing = await links.insert(a, newLink(ref("x"), target));
          await links.insert(a, newLink(ref("y"), target, "parent"));
          const outgoing = await links.insert(a, newLink(target, ref("z")));
          const inB = await links.insert(b, newLink(ref("x"), target));

          expect(await links.setTargetState(a, target, "deleted")).toBe(2);
          expect(await links.setTargetState(a, target, "deleted")).toBe(0);
          expect(await links.findById(a, pointing.link.id)).toMatchObject({
            targetState: "deleted",
          });
          expect(await links.findById(a, outgoing.link.id)).toMatchObject({ targetState: "live" });
          expect(await links.findById(b, inB.link.id)).toMatchObject({ targetState: "live" });

          expect(await links.setTargetState(a, target, "live")).toBe(2);
          expect(await links.findById(a, pointing.link.id)).toMatchObject({ targetState: "live" });
        });
      });
    });

    describe("wouldCycle", () => {
      test("detects a link that would close a cycle", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const [p, q, r] = [ref("p"), ref("q"), ref("r")];
          await chain(links, a, [p, q, r], "parent");

          expect(await links.wouldCycle(a, r, p, "parent", MAX_DEPTH)).toBe(true);
          expect(await links.wouldCycle(a, p, p, "parent", MAX_DEPTH)).toBe(true);
          expect(await links.wouldCycle(a, p, r, "parent", MAX_DEPTH)).toBe(false);
          expect(await links.wouldCycle(a, ref("s"), p, "parent", MAX_DEPTH)).toBe(false);
        });
      });

      test("follows live links of the same kind only", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const [p, q, r] = [ref("p"), ref("q"), ref("r")];
          await links.insert(a, newLink(p, q, "blocks"));
          const removed = await links.insert(a, newLink(q, r, "parent"));
          await links.softDelete(a, removed.link.id, new Date());

          expect(await links.wouldCycle(a, q, p, "blocks", MAX_DEPTH)).toBe(true);
          expect(await links.wouldCycle(a, q, p, "parent", MAX_DEPTH)).toBe(false);
          expect(await links.wouldCycle(a, r, q, "parent", MAX_DEPTH)).toBe(false);
        });
      });

      test("ignores links in another workspace", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const [p, q, r] = [ref("p"), ref("q"), ref("r")];
          await chain(links, a, [p, q, r], "parent");

          expect(await links.wouldCycle(a, r, p, "parent", MAX_DEPTH)).toBe(true);
          expect(await links.wouldCycle(b, r, p, "parent", MAX_DEPTH)).toBe(false);
        });
      });

      test("answers true when the walk is longer than the depth bound", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const within = Array.from({ length: MAX_DEPTH + 1 }, (_, index) => ref(`w-${index}`));
          const beyond = Array.from({ length: MAX_DEPTH + 2 }, (_, index) => ref(`b-${index}`));
          await chain(links, a, within, "parent");
          await chain(links, a, beyond, "parent");
          const [withinStart] = within;
          const [beyondStart] = beyond;
          if (!withinStart || !beyondStart) throw new Error("chains are not empty");

          expect(await links.wouldCycle(a, ref("new"), withinStart, "parent", MAX_DEPTH)).toBe(
            false,
          );
          expect(await links.wouldCycle(a, ref("new"), beyondStart, "parent", MAX_DEPTH)).toBe(
            true,
          );
        });
      });
    });

    describe("countOutgoing", () => {
      test("counts a symmetric link from either end", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a } = await workspaces();
          const [left, right] = [ref("left"), ref("right")];
          await links.insert(a, newLink(left, right, SYMMETRIC_APP_KIND));

          expect(await links.countOutgoing(a, left, SYMMETRIC_APP_KIND)).toBe(1);
          expect(await links.countOutgoing(a, right, SYMMETRIC_APP_KIND)).toBe(1);
        });
      });

      test("counts live links of one kind from the resource in its workspace", async () => {
        await withRepository(async ({ links, workspaces }) => {
          const { a, b } = await workspaces();
          const from = ref("doc");
          await links.insert(a, newLink(from, ref("x"), "blocks"));
          const removed = await links.insert(a, newLink(from, ref("y"), "blocks"));
          await links.insert(a, newLink(from, ref("z"), "blocks"));
          await links.insert(a, newLink(from, ref("x"), "parent"));
          await links.softDelete(a, removed.link.id, new Date());

          expect(await links.countOutgoing(a, from, "blocks")).toBe(2);
          expect(await links.countOutgoing(b, from, "blocks")).toBe(0);
          expect(await links.countOutgoing(a, ref("x"), "blocks")).toBe(0);
        });
      });
    });
  });
}
