import { describe, expect, test } from "bun:test";
import type {
  SearchCandidate,
  SearchDocument,
  SearchIndex,
  SearchQuery,
  SearchSections,
  SectionQuery,
} from "./search-index-port";

export interface SearchIndexHarness {
  readonly index: SearchIndex;
  /** The most candidates one query may return. */
  readonly maxCandidates: number;
  /** Two fresh workspaces the adapter may write to. */
  workspaces(): Promise<{ readonly a: string; readonly b: string }>;
}

export type WithSearchIndex = (
  work: (harness: SearchIndexHarness) => Promise<void>,
) => Promise<void>;

const APP = "fixture";
const OTHER_APP = "other";
const KIND = "probe";
const OTHER_KIND = "note";
const EARLIER = new Date("2026-09-01T00:00:00.000Z");
const MIDDLE = new Date("2026-09-10T00:00:00.000Z");
const LATER = new Date("2026-09-20T00:00:00.000Z");
const OVER_THE_CAP = 5;

const JUNK_INPUTS = [
  '"&|!:*()<->',
  "'",
  '"unbalanced',
  "or or or",
  "-",
  "!!!",
  ":*",
  "\\",
  "a & | b",
];

function doc(workspaceId: string, overrides: Partial<SearchDocument> = {}): SearchDocument {
  return {
    workspaceId,
    app: APP,
    kind: KIND,
    resourceId: "r-1",
    title: "Weekly groceries",
    body: "Buy apples and oranges",
    tags: ["home"],
    language: "english",
    resourceUpdatedAt: MIDDLE,
    ...overrides,
  };
}

function search(
  workspaceId: string,
  text: string,
  overrides: Partial<SearchQuery> = {},
): SearchQuery {
  return { workspaceId, text, apps: [APP, OTHER_APP], limit: 10, ...overrides };
}

function sections(
  workspaceId: string,
  parts: readonly (readonly [string, string, string])[],
): SearchSections {
  return {
    workspaceId,
    app: APP,
    kind: KIND,
    resourceId: "r-1",
    tags: [],
    language: "english",
    resourceUpdatedAt: MIDDLE,
    sections: parts.map(([sectionId, title, body]) => ({ sectionId, title, body })),
  };
}

function sectionSearch(
  workspaceId: string,
  text: string,
  overrides: Partial<SectionQuery> = {},
): SectionQuery {
  return { workspaceId, app: APP, kind: KIND, text, limit: 10, ...overrides };
}

function ids(candidates: readonly SearchCandidate[]): string[] {
  return candidates.map((candidate) => candidate.ref.id);
}

export function describeSearchIndexContract(name: string, withIndex: WithSearchIndex) {
  describe(`${name} search index contract`, () => {
    describe("upsert and remove", () => {
      test("finds an indexed document and returns its ref, snippet and time", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a));

          const [hit, ...rest] = await index.query(search(a, "oranges"));

          expect(rest).toEqual([]);
          expect(hit?.ref).toEqual({ app: APP, kind: KIND, id: "r-1" });
          expect(hit?.snippet).toContain("oranges");
          expect(hit?.snippet).not.toContain("<");
          expect(hit?.rank).toBeGreaterThan(0);
          expect(hit?.resourceUpdatedAt).toEqual(MIDDLE);
        });
      });

      test("an upsert of the same key replaces the document", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a));
          await index.upsert(doc(a));
          await index.upsert(doc(a, { title: "Garden", body: "Plant tulips", tags: [] }));

          expect(await index.query(search(a, "oranges"))).toEqual([]);
          expect(ids(await index.query(search(a, "tulips")))).toEqual(["r-1"]);
        });
      });

      test("remove deletes one document and tolerates a missing one", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a));
          await index.upsert(doc(a, { resourceId: "r-2" }));

          await index.remove({ workspaceId: a, app: APP, kind: KIND, resourceId: "r-1" });
          await index.remove({ workspaceId: a, app: APP, kind: KIND, resourceId: "missing" });

          expect(ids(await index.query(search(a, "oranges")))).toEqual(["r-2"]);
        });
      });

      test("removeAllFor deletes one app's documents in one workspace", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a, b } = await workspaces();
          await index.upsert(doc(a));
          await index.upsert(doc(a, { resourceId: "r-2", kind: OTHER_KIND }));
          await index.upsert(doc(a, { app: OTHER_APP }));
          await index.upsert(doc(b));

          expect(await index.removeAllFor({ workspaceId: a, app: APP })).toBe(2);

          expect((await index.query(search(a, "oranges"))).map((hit) => hit.ref.app)).toEqual([
            OTHER_APP,
          ]);
          expect(ids(await index.query(search(b, "oranges")))).toEqual(["r-1"]);
        });
      });
    });

    describe("language", () => {
      test("stems English words", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a, { body: "The children were running quickly" }));

          expect(ids(await index.query(search(a, "runs")))).toEqual(["r-1"]);
          expect(ids(await index.query(search(a, "quick")))).toEqual(["r-1"]);
        });
      });

      test("stems Arabic words", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a, { language: "arabic", title: "زيارة", body: "مكتبة المدينة" }));

          expect(ids(await index.query(search(a, "المكتبات")))).toEqual(["r-1"]);
        });
      });

      test("matches tags as whole words", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a, { tags: ["errands", "weekend"] }));

          expect(ids(await index.query(search(a, "weekend")))).toEqual(["r-1"]);
        });
      });

      test("ranks a title match above a body match", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a, { resourceId: "in-body", title: "Notes", body: "lanterns" }));
          await index.upsert(doc(a, { resourceId: "in-title", title: "Lanterns", body: "Notes" }));

          expect(ids(await index.query(search(a, "lanterns")))).toEqual(["in-title", "in-body"]);
        });
      });
    });

    describe("query input", () => {
      test.each(JUNK_INPUTS)("junk input %p returns a list instead of failing", async (text) => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a));
          expect(Array.isArray(await index.query(search(a, text)))).toBe(true);
        });
      });

      test("blank text, no apps or a zero limit match nothing", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a));

          expect(await index.query(search(a, "   "))).toEqual([]);
          expect(await index.query(search(a, "oranges", { apps: [] }))).toEqual([]);
          expect(await index.query(search(a, "oranges", { limit: 0 }))).toEqual([]);
        });
      });

      test("returns at most the limit, and never more than the cap", async () => {
        await withIndex(async ({ index, maxCandidates, workspaces }) => {
          const { a } = await workspaces();
          for (let position = 0; position < maxCandidates + OVER_THE_CAP; position += 1) {
            await index.upsert(doc(a, { resourceId: `r-${position}` }));
          }

          expect(await index.query(search(a, "oranges", { limit: 3 }))).toHaveLength(3);
          const capped = await index.query(search(a, "oranges", { limit: maxCandidates * 10 }));
          expect(capped).toHaveLength(maxCandidates);
        });
      });
    });

    describe("filters", () => {
      test("filters by app, kind, tags and update time", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a, { resourceId: "early", resourceUpdatedAt: EARLIER }));
          await index.upsert(doc(a, { resourceId: "late", resourceUpdatedAt: LATER }));
          await index.upsert(doc(a, { resourceId: "note", kind: OTHER_KIND, tags: ["home", "x"] }));
          await index.upsert(doc(a, { resourceId: "other-app", app: OTHER_APP }));
          const text = "oranges";

          const byApp = await index.query(search(a, text, { apps: [OTHER_APP] }));
          const byKind = await index.query(search(a, text, { kinds: [OTHER_KIND] }));
          const everyKind = await index.query(search(a, text, { kinds: [] }));
          const byTags = await index.query(search(a, text, { tags: ["home", "x"] }));
          const after = await index.query(search(a, text, { updatedAfter: MIDDLE }));
          const before = await index.query(search(a, text, { updatedBefore: MIDDLE }));

          expect(ids(byApp)).toEqual(["other-app"]);
          expect(ids(byKind)).toEqual(["note"]);
          expect(everyKind).toHaveLength(4);
          expect(ids(byTags)).toEqual(["note"]);
          expect(ids(after)).toEqual(["late"]);
          expect(ids(before)).toEqual(["early"]);
        });
      });
    });

    describe("sections", () => {
      test("replaceSections swaps a resource's sections; a hit names its section", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a, b } = await workspaces();
          await index.replaceSections(sections(a, [["s-1", "Fruit", "Buy oranges"]]));
          await index.replaceSections(
            sections(a, [
              ["s-2", "Fruit", "Buy apples"],
              ["s-3", "Garden", "Plant tulips"],
            ]),
          );
          await index.replaceSections(sections(b, [["s-1", "Fruit", "Buy apples"]]));

          expect(await index.querySections(sectionSearch(a, "oranges"))).toEqual([]);
          const [hit, ...rest] = await index.querySections(sectionSearch(a, "tulips"));
          expect(rest).toEqual([]);
          expect(hit).toMatchObject({ ref: { app: APP, kind: KIND, id: "r-1" }, sectionId: "s-3" });
          expect(hit?.snippet).toContain("tulips");
          expect(await index.query(search(a, "tulips"))).toEqual([]);
        });
      });

      test("filters by resource, and remove takes the sections with the document", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a } = await workspaces();
          await index.upsert(doc(a));
          await index.replaceSections(sections(a, [["s-1", "Fruit", "Buy apples"]]));
          await index.replaceSections({
            ...sections(a, [["s-1", "Fruit", "Buy apples"]]),
            resourceId: "r-2",
          });

          const only = sectionSearch(a, "apples", { resourceIds: ["r-2"] });
          expect(ids(await index.querySections(only))).toEqual(["r-2"]);
          const none = sectionSearch(a, "apples", { resourceIds: [] });
          expect(await index.querySections(none)).toEqual([]);

          await index.remove({ workspaceId: a, app: APP, kind: KIND, resourceId: "r-1" });
          expect(ids(await index.querySections(sectionSearch(a, "apples")))).toEqual(["r-2"]);
          expect(await index.removeAllFor({ workspaceId: a, app: APP })).toBe(0);
          expect(await index.querySections(sectionSearch(a, "apples"))).toEqual([]);
        });
      });
    });

    describe("tenancy", () => {
      test("a document in one workspace is never a hit in another", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a, b } = await workspaces();
          await index.upsert(doc(a));

          expect(ids(await index.query(search(a, "oranges")))).toEqual(["r-1"]);
          expect(await index.query(search(b, "oranges"))).toEqual([]);
        });
      });

      test("writes in one workspace never change another's documents", async () => {
        await withIndex(async ({ index, workspaces }) => {
          const { a, b } = await workspaces();
          await index.upsert(doc(a));

          await index.upsert(doc(b, { title: "Garden", body: "Plant tulips" }));
          await index.remove({ workspaceId: b, app: APP, kind: KIND, resourceId: "r-1" });
          expect(await index.removeAllFor({ workspaceId: b, app: APP })).toBe(0);

          expect(ids(await index.query(search(a, "oranges")))).toEqual(["r-1"]);
          expect(await index.query(search(a, "tulips"))).toEqual([]);
        });
      });
    });
  });
}
