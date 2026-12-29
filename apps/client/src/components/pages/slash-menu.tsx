"use client";

import type { Editor } from "@tiptap/core";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import { SLASH_ACTIONS, SLASH_ITEMS, type SlashItem } from "@/features/pages/blocks";
import type { UploadSlashItem } from "@/features/pages/blocks/block-definition";
import { matchSlashItems, type SlashQuery } from "@/features/pages/slash";
import { EditorPicker, type PickerKeyHandler } from "./editor-picker";

export interface SlashMenuProps {
  readonly editor: Editor;
  readonly query: SlashQuery;
  readonly keys: RefObject<PickerKeyHandler | null>;
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onUpload: (item: UploadSlashItem) => void;
  readonly onEmbed: () => void;
  readonly onDismiss: () => void;
}

/** The block picker under a `/` typed into an empty paragraph. */
export function SlashMenu({ editor, query, onUpload, onEmbed, ...picker }: SlashMenuProps) {
  const t = useTranslations("pages");
  const labelOf = (item: SlashItem) => t(`blocks.${item.id}`);
  const items = matchSlashItems(SLASH_ITEMS, query.text, labelOf);

  function choose(id: string) {
    const item = items.find((candidate) => candidate.id === id);
    if (item === undefined) return;
    const chain = editor.chain().focus().deleteRange({ from: query.from, to: query.to });
    if (item.action === SLASH_ACTIONS.insert) {
      item.insert(chain).run();
      return;
    }
    chain.run();
    if (item.action === SLASH_ACTIONS.upload) onUpload(item);
    else onEmbed();
  }

  return (
    <EditorPicker
      {...picker}
      editor={editor}
      emptyLabel={t("slashEmpty")}
      listLabel={t("slashMenu")}
      onChoose={choose}
      options={items.map((item) => ({ id: item.id, label: labelOf(item), icon: item.icon }))}
      query={query}
    />
  );
}
