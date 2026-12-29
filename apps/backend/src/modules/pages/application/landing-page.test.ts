import { describe, expect, test } from "bun:test";
import { createPageHarness } from "../testing/page-harness";

async function spaceWithLanding() {
  const h = createPageHarness();
  const space = await h.spaces.createSpace(h.ctx(), { name: "Notes" });
  const parent = await h.pages.createPage(h.ctx(), { parentId: space.rootPageId });
  const landing = await h.pages.createPage(h.ctx(), { parentId: parent.id });
  await h.spaces.updateSpace(h.ctx(), space.id, { landingPageId: landing.id });
  return { h, space, parent, landing };
}

describe("a space's landing page stays a live page of that space", () => {
  test("sending the landing page, or a page above it, to the trash clears it", async () => {
    const { h, space, parent } = await spaceWithLanding();
    await h.pages.archivePage(h.ctx(), parent.id);
    expect((await h.spaces.getSpace(h.ctx(), space.id)).landingPageId).toBeNull();
  });

  test("moving the landing page to another space clears it", async () => {
    const { h, space, landing } = await spaceWithLanding();
    h.advance(1);
    const other = await h.spaces.createSpace(h.ctx(), { name: "Other" });
    await h.pages.movePage(h.ctx(), landing.id, { parentId: other.rootPageId });
    expect((await h.spaces.getSpace(h.ctx(), space.id)).landingPageId).toBeNull();
  });

  test("moving it within its space keeps it", async () => {
    const { h, space, landing } = await spaceWithLanding();
    await h.pages.movePage(h.ctx(), landing.id, { parentId: space.rootPageId });
    expect((await h.spaces.getSpace(h.ctx(), space.id)).landingPageId).toBe(landing.id);
  });
});
