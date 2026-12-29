import { describe, expect, test } from "bun:test";
import { pageContent, pageRef } from "./page-content";
import type { PageDoc } from "./pages";
import { formatRef } from "./refs";

const OTHER = formatRef(pageRef("p2"));

const DOC: PageDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { id: "h", level: 1 }, content: [{ type: "text", text: "Plan" }] },
    {
      type: "paragraph",
      attrs: { id: "p" },
      content: [
        { type: "text", text: "See " },
        { type: "mention", attrs: { ref: OTHER, label: "Budget" } },
        { type: "text", text: " today" },
      ],
    },
    {
      type: "bulletList",
      attrs: { id: "l" },
      content: [
        {
          type: "listItem",
          attrs: { id: "li" },
          content: [
            { type: "paragraph", attrs: { id: "lp" }, content: [{ type: "text", text: "one" }] },
          ],
        },
      ],
    },
    { type: "image", attrs: { id: "i", fileId: "f1", src: "/files/w/f1" } },
    { type: "file", attrs: { id: "f", fileId: "f2", name: "a.pdf" } },
    {
      type: "paragraph",
      attrs: { id: "again" },
      content: [{ type: "mention", attrs: { ref: OTHER, label: "Budget" } }],
    },
  ],
};

describe("pageContent", () => {
  test("collects text by block, mentions and file ids once each", () => {
    expect(pageContent(DOC)).toEqual({
      text: "Plan\nSee Budget today\none\nBudget",
      mentions: [OTHER],
      fileIds: ["f1", "f2"],
    });
  });

  test("an empty body says nothing", () => {
    expect(pageContent({ type: "doc", content: [] })).toEqual({
      text: "",
      mentions: [],
      fileIds: [],
    });
  });
});
