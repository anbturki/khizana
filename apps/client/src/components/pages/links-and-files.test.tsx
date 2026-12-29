import { describe, expect, test } from "bun:test";
import { screen, waitFor } from "@testing-library/react";
import { SLASH_ACTIONS, SLASH_ITEMS } from "@/features/pages/blocks";
import { uploadPageFile } from "@/features/pages/files";
import { json, stubFetch } from "@/test/fetch-stub";
import { renderWithProviders } from "@/test/render";
import { BacklinksPanel } from "./backlinks-panel";

const PAGE = "33333333-3333-4333-8333-333333333333";
const SOURCE = "44444444-4444-4444-8444-444444444444";
// The fetch stub logs each body as JSON, so the test file's bytes are a JSON value.
const FILE_BYTES = "[]";

function backlink(app: string, kind: string, id: string, title: string) {
  return {
    link: { id: `l-${id}`, from: { app, kind, id } },
    far: { card: { title } },
  };
}

function envelope(data: unknown[]) {
  return { data, hasMore: false, nextCursor: null };
}

describe("backlinks panel", () => {
  test("lists what mentions the page, asking for incoming links of its reference", async () => {
    const calls = stubFetch(() =>
      json(
        envelope([
          backlink("platform", "page", SOURCE, "Weekly plan"),
          backlink("gym", "workout", "w1", "Leg day"),
        ]),
      ),
    );
    renderWithProviders(<BacklinksPanel pageId={PAGE} />);
    const pageLink = await screen.findByRole("link", { name: "Weekly plan" });
    expect(pageLink.getAttribute("href")).toBe(`/team/pages/${SOURCE}`);
    expect(screen.getByText("Leg day")).toBeDefined();
    const url = new URL(calls[0]?.url ?? "");
    expect(url.searchParams.get("anchor")).toBe(`khizana:platform/page/${PAGE}`);
    expect(url.searchParams.get("direction")).toBe("incoming");
  });

  test("renders nothing when nothing mentions the page", async () => {
    const calls = stubFetch(() => json(envelope([])));
    const { container } = renderWithProviders(<BacklinksPanel pageId={PAGE} />);
    await waitFor(() => expect(calls).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.innerHTML).toBe("");
  });
});

describe("page files", () => {
  test("an upload is stored for pages under the file's own type and name", async () => {
    const calls = stubFetch(() =>
      json({ id: "f1", name: "lantern.png", href: "/files/w1/f1" }, 201),
    );
    const file = new File([FILE_BYTES], "lantern.png", { type: "image/png" });
    const stored = await uploadPageFile("w1", file);
    expect(stored).toEqual({ id: "f1", name: "lantern.png", href: "/files/w1/f1" });
    const url = new URL(calls[0]?.url ?? "");
    expect(url.pathname).toBe("/api/workspaces/w1/files");
    expect(url.searchParams.get("app")).toBe("platform");
    expect(url.searchParams.get("name")).toBe("lantern.png");
  });

  test("a refused upload surfaces the server's reason", async () => {
    stubFetch(() => json({ code: "files.too_large", message: "The file is too large." }, 422));
    const file = new File([FILE_BYTES], "big.png", { type: "image/png" });
    await expect(uploadPageFile("w1", file)).rejects.toThrow("The file is too large.");
  });

  test("the slash menu offers image and file blocks that keep the stored file's id", () => {
    const uploads = SLASH_ITEMS.filter((item) => item.action === SLASH_ACTIONS.upload);
    expect(uploads.map((item) => item.id)).toEqual(["image", "file"]);
    const stored = { id: "f1", name: "a.png", href: "/files/w1/f1" };
    const nodes = uploads.map((item) =>
      item.action === SLASH_ACTIONS.upload ? item.node(stored) : null,
    );
    expect(nodes).toEqual([
      { type: "image", attrs: { src: stored.href, alt: stored.name, fileId: stored.id } },
      { type: "file", attrs: { fileId: stored.id, name: stored.name, href: stored.href } },
    ]);
  });
});
