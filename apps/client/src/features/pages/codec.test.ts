import { describe, expect, test } from "bun:test";
import { type PageDoc, UNSUPPORTED_BLOCK } from "@khizana/shared/host";
import { fromEditorDoc, ORIGINAL_ATTR, toEditorDoc } from "./codec";

const UNKNOWN = { type: "formField", attrs: { id: "f1", label: "Email", required: true } };
const KNOWN = { type: "paragraph", attrs: { id: "p1" }, content: [{ type: "text", text: "hi" }] };
const DOC: PageDoc = { type: "doc", content: [KNOWN, UNKNOWN] };

describe("page codec", () => {
  test("an unknown block loads as a placeholder that holds it, under the same id", () => {
    const loaded = toEditorDoc(DOC);
    expect(loaded.content[0]).toEqual(KNOWN);
    expect(loaded.content[1]).toEqual({
      type: UNSUPPORTED_BLOCK,
      attrs: { id: "f1", [ORIGINAL_ATTR]: UNKNOWN },
    });
  });

  test("the round trip gives back the stored body", () => {
    expect(fromEditorDoc(toEditorDoc(DOC))).toEqual(DOC);
  });

  test("a stored block named unsupported is wrapped, so its own data survives", () => {
    const stored: PageDoc = {
      type: "doc",
      content: [{ type: UNSUPPORTED_BLOCK, attrs: { id: "u1", note: "x" } }],
    };
    expect(fromEditorDoc(toEditorDoc(stored))).toEqual(stored);
  });

  test("editor JSON that is not a page body is not saved", () => {
    expect(fromEditorDoc({ type: "doc", content: [{ type: "paragraph" }] })).toBeNull();
    expect(fromEditorDoc(null)).toBeNull();
  });
});
