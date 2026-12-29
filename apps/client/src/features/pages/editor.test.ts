import { afterEach, describe, expect, test } from "bun:test";
import { type PageDoc, pageContent, pageDocSchema, pageDocWriteSchema } from "@khizana/shared/host";
import { Editor } from "@tiptap/core";
import { moveBlock } from "./block-move";
import { editorExtensions } from "./blocks";
import { fromEditorDoc, sameBodyIgnoringIds, toEditorDoc } from "./codec";
import { findState, replaceAll, setFindQuery } from "./find-replace";

const STORED: PageDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { id: "h1", level: 1 }, content: [{ type: "text", text: "Plan" }] },
    { type: "paragraph", attrs: { id: "p1" }, content: [{ type: "text", text: "First" }] },
    {
      type: "kanbanBoard",
      attrs: { id: "k1", columns: ["todo", "done"] },
      content: [{ type: "kanbanCard", text: "kept as is" }],
    },
    { type: "callout", attrs: { id: "c1" }, content: [{ type: "text", text: "Note" }] },
  ],
};

const editors: Editor[] = [];

function load(doc: PageDoc): Editor {
  const editor = new Editor({
    extensions: editorExtensions({
      unsupportedLabel: "Not installed",
      fileUrl: (id) => `/files/w1/${id}`,
    }),
    content: toEditorDoc(doc),
  });
  editors.push(editor);
  return editor;
}

function saved(editor: Editor): PageDoc {
  const doc = fromEditorDoc(editor.getJSON());
  if (doc === null) throw new Error("the editor produced a body the schema refuses");
  return doc;
}

function topIds(doc: PageDoc): string[] {
  return doc.content.map((block) => block.attrs.id);
}

afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
});

describe("page editor round trip", () => {
  test("a stored body comes back unchanged in type, ids and text", () => {
    const back = saved(load(STORED));
    expect(topIds(back)).toEqual(["h1", "p1", "k1", "c1"]);
    expect(back.content.map((block) => block.type)).toEqual([
      "heading",
      "paragraph",
      "kanbanBoard",
      "callout",
    ]);
    expect(back.content[0]).toMatchObject({ attrs: { id: "h1", level: 1 } });
    expect(pageDocSchema.safeParse(back).success).toBe(true);
  });

  test("a block of a type that is not installed is saved exactly as it was stored", () => {
    const editor = load(STORED);
    editor.commands.insertContentAt(editor.state.doc.content.size, {
      type: "paragraph",
      content: [{ type: "text", text: "added" }],
    });
    expect(saved(editor).content[2]).toEqual(STORED.content[2]);
  });

  test("mentions and the file ids of image and file blocks survive the editor", () => {
    const ref = "khizana:platform/page/p2";
    const doc: PageDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { id: "m" },
          content: [
            { type: "text", text: "see " },
            { type: "mention", attrs: { ref, label: "Budget" } },
          ],
        },
        { type: "image", attrs: { id: "i", src: "/files/w/f1", fileId: "f1" } },
        { type: "file", attrs: { id: "f", fileId: "f2", name: "a.pdf", href: "/files/w/f2" } },
      ],
    };
    const content = pageContent(saved(load(doc)));
    expect(content.mentions).toEqual([ref]);
    expect(content.fileIds).toEqual(["f1", "f2"]);
    expect(content.text).toContain("see Budget");
  });

  test("a table keeps its header row and cells through the editor, and a new one saves", () => {
    const cell = (type: string, id: string, text: string) => ({
      type,
      attrs: { colspan: 1, rowspan: 1, colwidth: null, align: null },
      content: [{ type: "paragraph", attrs: { id }, content: [{ type: "text", text }] }],
    });
    const doc: PageDoc = {
      type: "doc",
      content: [
        {
          type: "table",
          attrs: { id: "t1" },
          content: [
            {
              type: "tableRow",
              content: [cell("tableHeader", "a", "Item"), cell("tableHeader", "b", "Who")],
            },
            {
              type: "tableRow",
              content: [cell("tableCell", "c", "rope"), cell("tableCell", "d", "Sam")],
            },
          ],
        },
      ],
    };
    const editor = load(doc);
    expect(saved(editor)).toEqual(doc);

    editor.chain().setTextSelection(editor.state.doc.content.size).insertTable().run();
    expect(editor.commands.goToNextCell()).toBe(true);
    const back = saved(editor);
    expect(back.content.filter((block) => block.type === "table")).toHaveLength(2);
    expect(pageDocWriteSchema.safeParse(back).success).toBe(true);
  });
});

describe("embeds", () => {
  test("an embed block survives the editor unchanged, with or without its optional attributes", () => {
    const page = "3f1c2b8e-0d6a-4f1e-9b7a-2c5d8e9f0a1b";
    const doc: PageDoc = {
      type: "doc",
      content: [
        { type: "embed", attrs: { id: "e1", page, target: "b1", mode: "pinned", version: 4 } },
        { type: "embed", attrs: { id: "e2", page, mode: "latest" } },
      ],
    };
    expect(saved(load(doc))).toEqual(doc);
  });
});

describe("file links", () => {
  test("image and file blocks are drawn from the stored file id, never from a link in the body", () => {
    const doc: PageDoc = {
      type: "doc",
      content: [
        { type: "image", attrs: { id: "i", fileId: "f1", src: "https://evil.example/a.png" } },
        {
          type: "file",
          attrs: { id: "f", fileId: "f2", name: "a.pdf", href: "javascript:alert(1)" },
        },
      ],
    };
    const dom = load(doc).view.dom;
    expect(dom.querySelector("img")?.getAttribute("src")).toBe("/files/w1/f1");
    expect(dom.querySelector("a")?.getAttribute("href")).toBe("/files/w1/f2");
    expect(dom.innerHTML).not.toContain("javascript:");
    expect(dom.innerHTML).not.toContain("evil.example");
  });
});

describe("block ids", () => {
  test("a new block gets an id; existing blocks keep theirs through edits", () => {
    const editor = load(STORED);
    editor.commands.insertContentAt(editor.state.doc.content.size, {
      type: "paragraph",
      content: [{ type: "text", text: "new" }],
    });
    editor.commands.setTextSelection(3);
    editor.commands.insertContent("ning ");
    const ids = topIds(saved(editor));
    expect(ids.slice(0, 4)).toEqual(["h1", "p1", "k1", "c1"]);
    expect(ids[4]).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // The editor keeps an empty paragraph after a closing block you cannot type into, so only the
  // stored blocks are compared.
  test("moving a block keeps every id and only changes the order", () => {
    const editor = load(STORED);
    const tr = moveBlock(editor.state, 3, 0);
    if (tr === null) throw new Error("the move should change the order");
    editor.view.dispatch(tr);
    expect(topIds(saved(editor)).slice(0, 4)).toEqual(["c1", "h1", "p1", "k1"]);
    const down = moveBlock(editor.state, 0, 4);
    if (down === null) throw new Error("the move should change the order");
    editor.view.dispatch(down);
    expect(topIds(saved(editor)).slice(0, 4)).toEqual(["h1", "p1", "k1", "c1"]);
  });

  test("a move onto its own slot or out of range changes nothing", () => {
    const editor = load(STORED);
    expect(moveBlock(editor.state, 1, 1)).toBeNull();
    expect(moveBlock(editor.state, 1, 2)).toBeNull();
    expect(moveBlock(editor.state, 9, 0)).toBeNull();
  });
});

describe("formatting", () => {
  const text = (value: string, marks?: { type: string; attrs?: Record<string, unknown> }[]) => ({
    type: "text",
    text: value,
    marks,
  });
  const DOC: PageDoc = {
    type: "doc",
    content: [
      { type: "tableOfContents", attrs: { id: "toc" } },
      { type: "callout", attrs: { id: "c", tone: "warning" }, content: [text("Careful")] },
      { type: "codeBlock", attrs: { id: "k", language: "ts" }, content: [text("let a = 1;")] },
      {
        type: "paragraph",
        attrs: { id: "p" },
        content: [
          text("due ", [{ type: "underline" }]),
          { type: "date", attrs: { date: "2026-11-12" } },
          text(" H", [{ type: "highlight", attrs: { tone: "amber" } }]),
          text("2", [{ type: "subscript" }]),
          text("O", [{ type: "textColor", attrs: { tone: "rose" } }]),
          text("2", [{ type: "superscript" }]),
        ],
      },
      { type: "image", attrs: { id: "i", fileId: "f1", size: "small", caption: "Sunset" } },
    ],
  };

  test("tones, marks, dates, captions and a table of contents survive the editor and the write schema", () => {
    const back = saved(load(DOC));
    expect(sameBodyIgnoringIds(back, DOC)).toBe(true);
    expect(pageDocWriteSchema.safeParse(back).success).toBe(true);
    expect(pageContent(back).text).toContain("due 2026-11-12 H2O2");

    const neon = { ...DOC, content: [{ type: "callout", attrs: { id: "c", tone: "neon" } }] };
    expect(pageDocWriteSchema.safeParse(neon).success).toBe(false);
  });

  test("find and replace changes every match and nothing else", () => {
    const editor = load(STORED);
    setFindQuery(editor, "n");
    expect(findState(editor.state).matches).toHaveLength(2);
    replaceAll(editor, "m");
    expect(pageContent(saved(editor)).text).toContain("Plam\nFirst\nkept as is\nmote");
    expect(findState(editor.state).matches).toHaveLength(0);
  });
});
