import { describe, expect, test } from "bun:test";
import { NotFoundError, UnprocessableError } from "@anbase/errors";
import { SPACE_AUDIT_ACTIONS } from "../../audit/core/audit-actions";
import {
  createPageHarness,
  OTHER_WORKSPACE,
  type PageHarness,
  USERS,
} from "../testing/page-harness";

async function twoSpaces(h: PageHarness) {
  const a = await h.spaces.createSpace(h.ctx(), { name: "A" });
  const b = await h.spaces.createSpace(h.ctx(), { name: "B" });
  return { a, b };
}

const ids = (views: readonly { id: string }[]) => views.map((view) => view.id);

describe("space pins", () => {
  test("pins are kept in order, per member, and audited", async () => {
    const h = createPageHarness();
    const { a, b } = await twoSpaces(h);
    await h.spaces.pinSpace(h.ctx(), b.id);
    const pinned = await h.spaces.pinSpace(h.ctx(), a.id);
    expect(ids(pinned)).toEqual([b.id, a.id]);
    expect(await h.spaces.listPins(h.ctx(USERS.owner))).toEqual([]);
    expect(h.audit.events.at(-1)).toMatchObject({
      action: SPACE_AUDIT_ACTIONS.pinned,
      target: { kind: "space", id: a.id },
      actor: { id: USERS.editor },
    });
  });

  test("pinning twice and unpinning what is not pinned change nothing", async () => {
    const h = createPageHarness();
    const { a } = await twoSpaces(h);
    await h.spaces.pinSpace(h.ctx(), a.id);
    const rows = h.audit.events.length;
    await h.spaces.pinSpace(h.ctx(), a.id);
    await h.spaces.unpinSpace(h.ctx(USERS.owner), a.id);
    expect(h.audit.events).toHaveLength(rows);
    expect(ids(await h.spaces.unpinSpace(h.ctx(), a.id))).toEqual([]);
  });

  test("reorder takes the pinned spaces in a new order and refuses anything else", async () => {
    const h = createPageHarness();
    const { a, b } = await twoSpaces(h);
    await h.spaces.pinSpace(h.ctx(), a.id);
    await h.spaces.pinSpace(h.ctx(), b.id);
    expect(ids(await h.spaces.reorderPins(h.ctx(), [b.id, a.id]))).toEqual([b.id, a.id]);
    const stranger = h.spaces.reorderPins(h.ctx(), [b.id, crypto.randomUUID()]);
    await expect(stranger).rejects.toBeInstanceOf(UnprocessableError);
    const twice = h.spaces.reorderPins(h.ctx(), [b.id, b.id]);
    await expect(twice).rejects.toBeInstanceOf(UnprocessableError);
  });

  test("a space in the trash drops off the list but keeps its pin for when it returns", async () => {
    const h = createPageHarness();
    const { a, b } = await twoSpaces(h);
    await h.spaces.pinSpace(h.ctx(), a.id);
    await h.spaces.pinSpace(h.ctx(), b.id);
    await h.pages.archivePage(h.ctx(), a.rootPageId);
    expect(ids(await h.spaces.listPins(h.ctx()))).toEqual([b.id]);
    await h.spaces.reorderPins(h.ctx(), [b.id]);
    await h.pages.restorePage(h.ctx(), a.rootPageId);
    expect(ids(await h.spaces.listPins(h.ctx()))).toEqual([b.id, a.id]);
  });

  test("a viewer may pin; another workspace's space and a stranger are not found", async () => {
    const h = createPageHarness();
    const { a } = await twoSpaces(h);
    expect(ids(await h.spaces.pinSpace(h.ctx(USERS.viewer), a.id))).toEqual([a.id]);
    const outsider = h.ctx(USERS.outsider, OTHER_WORKSPACE);
    await expect(h.spaces.pinSpace(outsider, a.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(h.spaces.listPins(h.ctx(USERS.outsider))).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("landing page", () => {
  test("a space opens on a live page of its own; anything else is refused", async () => {
    const h = createPageHarness();
    const { a, b } = await twoSpaces(h);
    const page = await h.pages.createPage(h.ctx(), { parentId: a.rootPageId });
    const updated = await h.spaces.updateSpace(h.ctx(), a.id, { landingPageId: page.id });
    expect(updated.landingPageId).toBe(page.id);
    const foreign = h.spaces.updateSpace(h.ctx(), b.id, { landingPageId: page.id });
    await expect(foreign).rejects.toBeInstanceOf(UnprocessableError);
    await h.pages.archivePage(h.ctx(), page.id);
    const trashed = h.spaces.updateSpace(h.ctx(), a.id, { landingPageId: page.id });
    await expect(trashed).rejects.toBeInstanceOf(UnprocessableError);
    const cleared = await h.spaces.updateSpace(h.ctx(), a.id, { landingPageId: null });
    expect(cleared.landingPageId).toBeNull();
  });
});
