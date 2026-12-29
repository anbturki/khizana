"use client";

import type { Editor } from "@tiptap/core";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import { matchEmojis } from "@/features/pages/emoji";
import type { SlashQuery } from "@/features/pages/slash";
import { EditorPicker, type PickerKeyHandler } from "./editor-picker";

export interface EmojiMenuProps {
  readonly editor: Editor;
  readonly query: SlashQuery;
  readonly keys: RefObject<PickerKeyHandler | null>;
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onDismiss: () => void;
}

/** The emoji picker under a `:name`; the choice replaces the name with the emoji itself. */
export function EmojiMenu({ editor, query, ...picker }: EmojiMenuProps) {
  const t = useTranslations("pages");
  const matches = matchEmojis(query.text);

  function choose(name: string) {
    const emoji = matches.find((candidate) => candidate.name === name);
    if (emoji === undefined) return;
    editor
      .chain()
      .focus()
      .deleteRange({ from: query.from, to: query.to })
      .insertContent(emoji.char)
      .run();
  }

  return (
    <EditorPicker
      {...picker}
      editor={editor}
      emptyLabel={t("emojiEmpty")}
      listLabel={t("emojiMenu")}
      onChoose={choose}
      options={matches.map((emoji) => ({
        id: emoji.name,
        label: `:${emoji.name}:`,
        icon: emoji.char,
      }))}
      query={query}
    />
  );
}
