import { describe, expect, test } from "bun:test";
import { emptyPageDoc, MAX_DOC_DEPTH, pageDocSchema } from "./pages";

const paragraph = (id: string) => ({ type: "paragraph", attrs: { id }, content: [] });

describe("pageDocSchema", () => {
  test("accepts the empty doc and blocks with ids, keeping unknown fields", () => {
    expect(pageDocSchema.safeParse(emptyPageDoc()).success).toBe(true);
    const doc = { type: "doc", content: [{ ...paragraph("b1"), marks: ["keep"] }] };
    const parsed: unknown = pageDocSchema.parse(doc);
    expect(parsed).toEqual(doc);
  });

  test("refuses a top-level block without an id or with a malformed one", () => {
    const noId = { type: "doc", content: [{ type: "paragraph", attrs: {} }] };
    const badId = { type: "doc", content: [paragraph("has space")] };
    expect(pageDocSchema.safeParse(noId).success).toBe(false);
    expect(pageDocSchema.safeParse(badId).success).toBe(false);
  });

  test("refuses an id used twice, nested ids included", () => {
    const nested = {
      type: "doc",
      content: [{ type: "bulletList", attrs: { id: "l1" }, content: [paragraph("l1")] }],
    };
    const twice = { type: "doc", content: [paragraph("b1"), paragraph("b1")] };
    expect(pageDocSchema.safeParse(nested).success).toBe(false);
    expect(pageDocSchema.safeParse(twice).success).toBe(false);
  });

  test("image and file blocks link only to their own stored file", () => {
    const doc = (block: Record<string, unknown>) => ({ type: "doc", content: [block] });
    const image = (attrs: Record<string, unknown>) =>
      doc({ type: "image", attrs: { id: "i", ...attrs } });
    const file = (attrs: Record<string, unknown>) =>
      doc({ type: "file", attrs: { id: "f", ...attrs } });
    expect(pageDocSchema.safeParse(image({ fileId: "f1", src: "/files/w1/f1" })).success).toBe(
      true,
    );
    expect(pageDocSchema.safeParse(image({ fileId: "f1" })).success).toBe(true);
    expect(
      pageDocSchema.safeParse(image({ fileId: "f1", src: "https://evil.example/x.png" })).success,
    ).toBe(false);
    expect(pageDocSchema.safeParse(image({ fileId: "f1", src: "/files/w1/f2" })).success).toBe(
      false,
    );
    expect(pageDocSchema.safeParse(image({ src: "/files/w1/f1" })).success).toBe(false);
    expect(
      pageDocSchema.safeParse(file({ fileId: "f2", href: "javascript:alert(1)" })).success,
    ).toBe(false);
    expect(
      pageDocSchema.safeParse(file({ fileId: "f2", href: "//evil.example/files/w/f2" })).success,
    ).toBe(false);
  });

  test("refuses a body nested deeper than the cap", () => {
    let node: Record<string, unknown> = { type: "paragraph", attrs: { id: "leaf" } };
    for (let level = 0; level <= MAX_DOC_DEPTH; level += 1) {
      node = { type: "blockquote", attrs: { id: `q${level}` }, content: [node] };
    }
    expect(pageDocSchema.safeParse({ type: "doc", content: [node] }).success).toBe(false);
  });

  test("refuses anything that is not a doc", () => {
    expect(pageDocSchema.safeParse({ type: "paragraph", content: [] }).success).toBe(false);
    expect(pageDocSchema.safeParse(null).success).toBe(false);
  });
});
