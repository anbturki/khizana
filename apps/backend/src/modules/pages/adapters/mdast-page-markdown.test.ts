import { describe, expect, test } from "bun:test";
import { formatRef, type PageDoc, pageRef } from "@khizana/shared/host";
import { createMdastPageMarkdown } from "./mdast-page-markdown";

const codec = createMdastPageMarkdown();
const REF = formatRef(pageRef("33333333-3333-4333-8333-333333333333"));

function ids() {
  let next = 0;
  return () => {
    next += 1;
    return `n${next}`;
  };
}

const DOC: PageDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { id: "h", level: 2 }, content: [{ type: "text", text: "Plan" }] },
    {
      type: "paragraph",
      attrs: { id: "p" },
      content: [
        { type: "text", text: "Read " },
        { type: "text", text: "this", marks: [{ type: "bold" }] },
        { type: "text", text: " and " },
        { type: "mention", attrs: { ref: REF, label: "Budget" } },
      ],
    },
    {
      type: "taskList",
      attrs: { id: "t" },
      content: [
        {
          type: "taskItem",
          attrs: { id: "ti", checked: true },
          content: [
            { type: "paragraph", attrs: { id: "tp" }, content: [{ type: "text", text: "done" }] },
          ],
        },
      ],
    },
    { type: "callout", attrs: { id: "c" }, content: [{ type: "text", text: "Mind the gap" }] },
    {
      type: "codeBlock",
      attrs: { id: "k", language: "ts" },
      content: [{ type: "text", text: "let a = 1;" }],
    },
    { type: "horizontalRule", attrs: { id: "r" } },
    { type: "kanbanBoard", attrs: { id: "x", columns: 3 } },
  ],
};

describe("markdown projection", () => {
  test("every block shows by id; an unknown block has no markdown and shows as a marker", () => {
    const projected = codec.project(DOC);
    expect(projected.blocks.map((block) => [block.id, block.markdown])).toEqual([
      ["h", "## Plan"],
      ["p", `Read **this** and [Budget](${REF})`],
      ["t", "* [x] done"],
      ["c", "> \\[!NOTE]\n> Mind the gap"],
      ["k", "```ts\nlet a = 1;\n```"],
      ["r", "***"],
      ["x", null],
    ]);
    expect(projected.markdown).toContain("<!-- block x: kanbanBoard, not shown as markdown -->");
  });
});

describe("markdown parse", () => {
  test("parses the block set back with fresh ids, mentions as references", () => {
    const blocks = codec.parse(
      `## Plan\n\nRead **this** and [Budget](${REF})\n\n- [ ] todo\n\n> [!NOTE]\n> Mind\n\n1. one\n\n---`,
      ids(),
    );
    expect(blocks.map((block) => block.type)).toEqual([
      "heading",
      "paragraph",
      "taskList",
      "callout",
      "orderedList",
      "horizontalRule",
    ]);
    expect(blocks[0]).toMatchObject({ attrs: { id: "n1", level: 2 } });
    expect(JSON.stringify(blocks[1])).toContain(
      `"type":"mention","attrs":{"ref":"${REF}","label":"Budget"}`,
    );
    expect(JSON.stringify(blocks[1])).toContain(`"marks":[{"type":"bold"}]`);
    expect(blocks[3]).toMatchObject({ content: [{ type: "text", text: "Mind" }] });
  });

  test("projection then parse keeps what the block set can say", () => {
    const known: PageDoc = { type: "doc", content: DOC.content.slice(0, 6) };
    const again = codec.parse(codec.project(known).markdown, ids());
    expect(codec.project({ type: "doc", content: again }).markdown).toBe(
      codec.project(known).markdown,
    );
  });

  test("callout tones and a table of contents round trip; editor-only inline has no lossless form", () => {
    const tones = ["info", "warning", "success", "danger"] as const;
    const doc: PageDoc = {
      type: "doc",
      content: [
        ...tones.map((tone) => ({
          type: "callout",
          attrs: { id: tone, tone },
          content: [{ type: "text", text: tone }],
        })),
        { type: "tableOfContents", attrs: { id: "toc" } },
      ],
    };
    const markdown = codec.project(doc).markdown;
    expect(markdown).toContain("> \\[!CAUTION]\n> danger");
    const again = codec.parse(markdown, ids());
    expect(again.map((block) => [block.type, block.attrs.tone])).toEqual([
      ...tones.map((tone) => ["callout", tone]),
      ["tableOfContents", undefined],
    ]);
    expect(again.every((block) => codec.hasLosslessForm(block))).toBe(true);

    const dated = {
      type: "paragraph",
      attrs: { id: "d" },
      content: [
        { type: "text", text: "due " },
        { type: "date", attrs: { date: "2026-11-12" } },
        { type: "text", text: " now", marks: [{ type: "underline" }] },
      ],
    };
    expect(codec.project({ type: "doc", content: [dated] }).markdown).toBe("due 2026-11-12 now");
    expect(codec.hasLosslessForm(dated)).toBe(false);
  });

  test("image and file blocks and unknown blocks have no lossless form", () => {
    expect(codec.hasLosslessForm({ type: "paragraph", attrs: { id: "a" } })).toBe(true);
    expect(codec.hasLosslessForm({ type: "image", attrs: { id: "a" } })).toBe(false);
    expect(codec.hasLosslessForm({ type: "kanbanBoard", attrs: { id: "a" } })).toBe(false);
  });
});
