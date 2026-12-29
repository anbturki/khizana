import { describe, expect, test } from "bun:test";
import { NotFoundError } from "@anbase/errors";
import { PAGE_LIMITS, type PageDoc } from "@khizana/shared/host";
import { PAGE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import {
  createPageHarness,
  OTHER_WORKSPACE,
  type PageHarness,
  USERS,
} from "../testing/page-harness";

function body(text: string): PageDoc {
  return {
    type: "doc",
    content: [{ type: "paragraph", attrs: { id: "b" }, content: [{ type: "text", text }] }],
  };
}

async function save(h: PageHarness, pageId: string, text: string, user: string = USERS.editor) {
  const current = await h.pages.getPage(h.ctx(user), pageId);
  return h.pages.updatePage(h.ctx(user), pageId, {
    doc: body(text),
    docVersion: current.docVersion,
  });
}

const LATER = PAGE_LIMITS.versionDebounceMs + 1;

describe("page history", () => {
  test("a burst of saves by one member keeps one version; a pause starts the next", async () => {
    const h = createPageHarness();
    const { rootPageId } = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    h.advance(LATER);
    await save(h, rootPageId, "a");
    await save(h, rootPageId, "ab");
    h.advance(LATER);
    await save(h, rootPageId, "abc");
    const versions = await h.pages.listVersions(h.ctx(), rootPageId);
    expect(versions.map((v) => v.version)).toEqual([4, 3, 1]);
  });

  test("another member's save is its own version even inside the window", async () => {
    const h = createPageHarness();
    const { rootPageId } = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    h.advance(LATER);
    await save(h, rootPageId, "mine");
    await save(h, rootPageId, "theirs", USERS.owner);
    const versions = await h.pages.listVersions(h.ctx(), rootPageId);
    expect(versions.map((v) => [v.version, v.actorId])).toEqual([
      [3, USERS.owner],
      [2, USERS.editor],
      [1, USERS.editor],
    ]);
  });

  test("a page keeps only its newest versions", async () => {
    const h = createPageHarness();
    const { rootPageId } = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    for (let index = 0; index < PAGE_LIMITS.versionsPerPage + 5; index += 1) {
      h.advance(LATER);
      await save(h, rootPageId, `v${index}`);
    }
    const versions = await h.pages.listVersions(h.ctx(), rootPageId);
    expect(versions).toHaveLength(PAGE_LIMITS.versionsPerPage);
    expect(versions[0]?.version).toBe(PAGE_LIMITS.versionsPerPage + 6);
  });

  test("restore puts an earlier body back as a new version and is audited", async () => {
    const h = createPageHarness();
    const { rootPageId } = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    h.advance(LATER);
    await save(h, rootPageId, "good");
    h.advance(LATER);
    await save(h, rootPageId, "bad");
    const restored = await h.pages.restoreVersion(h.ctx(), rootPageId, 2);
    expect(restored.doc).toEqual(body("good"));
    expect(restored.docVersion).toBe(4);
    expect(h.audit.events.at(-1)?.action).toBe(PAGE_AUDIT_ACTIONS.versionRestored);
    expect((await h.pages.listVersions(h.ctx(), rootPageId))[0]?.version).toBe(4);
  });

  test("versions of another workspace's page are not found; a viewer reads but cannot restore", async () => {
    const h = createPageHarness();
    const { rootPageId } = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
    const outsider = h.ctx(USERS.outsider, OTHER_WORKSPACE);
    await expect(h.pages.listVersions(outsider, rootPageId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(h.pages.restoreVersion(outsider, rootPageId, 1)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(await h.pages.listVersions(h.ctx(USERS.viewer), rootPageId)).toHaveLength(1);
    await expect(h.pages.restoreVersion(h.ctx(USERS.viewer), rootPageId, 1)).rejects.toBeDefined();
    await expect(h.pages.restoreVersion(h.ctx(), rootPageId, 99)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
