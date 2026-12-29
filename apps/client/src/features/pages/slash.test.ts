import { afterEach, describe, expect, test } from "bun:test";
import { Editor } from "@tiptap/core";
import { editorExtensions, SLASH_ITEMS } from "./blocks";
import { matchSlashItems, mentionQuery, slashQuery } from "./slash";

describe("mentionQuery", () => {
  test("opens on an @ at a word start, anywhere in a line", () => {
    expect(mentionQuery(typed("@").state)).toEqual({ text: "", from: 1, to: 2 });
    expect(mentionQuery(typed("see @Bud").state)).toEqual({ text: "bud", from: 5, to: 9 });
  });

  test("stays closed inside a word, such as an email address", () => {
    expect(mentionQuery(typed("sam@example").state)).toBeNull();
  });
});

const editors: Editor[] = [];

function typed(text: string): Editor {
  const editor = new Editor({
    extensions: editorExtensions({ unsupportedLabel: "", fileUrl: (id) => id }),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
  });
  editor.commands.setTextSelection(text.length + 1);
  editors.push(editor);
  return editor;
}

afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
});

describe("slashQuery", () => {
  test("opens on a paragraph holding only a slash and a query", () => {
    expect(slashQuery(typed("/").state)).toEqual({ text: "", from: 1, to: 2 });
    expect(slashQuery(typed("/Head").state)).toMatchObject({ text: "head", from: 1, to: 6 });
  });

  test("stays closed for a slash inside other text", () => {
    expect(slashQuery(typed("a/b").state)).toBeNull();
    expect(slashQuery(typed("and /h").state)).toBeNull();
  });
});

describe("matchSlashItems", () => {
  const label = (id: string) => id.replace(/(\d)$/, " $1");

  test("an empty query lists every item", () => {
    expect(matchSlashItems(SLASH_ITEMS, "", (item) => label(item.id))).toHaveLength(
      SLASH_ITEMS.length,
    );
  });

  test("matches label words and keywords by prefix", () => {
    const ids = (query: string) =>
      matchSlashItems(SLASH_ITEMS, query, (item) => label(item.id)).map((item) => item.id);
    expect(ids("h2")).toEqual(["heading2"]);
    expect(ids("todo")).toEqual(["taskList"]);
    expect(ids("divider")).toEqual(["horizontalRule"]);
    expect(ids("zzz")).toEqual([]);
  });
});
