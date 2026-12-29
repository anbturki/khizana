"use client";

import {
  DATE_ATTR,
  DATE_NODE,
  formatRef,
  MENTION_LABEL_ATTR,
  MENTION_NODE,
  MENTION_REF_ATTR,
  pageRef,
} from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import { CalendarDays, FileText } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { RefObject } from "react";
import type { PageTreeItem } from "@/features/pages/api";
import { type DateOption, dateOfOption, dateOptions } from "@/features/pages/date-options";
import type { SlashQuery } from "@/features/pages/slash";
import { EditorPicker, type PickerKeyHandler } from "./editor-picker";

const MAX_OPTIONS = 8;

export interface MentionMenuProps {
  readonly editor: Editor;
  readonly query: SlashQuery;
  /** Pages the member can mention, the current one left out. */
  readonly pages: readonly PageTreeItem[];
  readonly keys: RefObject<PickerKeyHandler | null>;
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onDismiss: () => void;
}

const DATE_STYLE = { dateStyle: "medium", timeZone: "UTC" } as const;

/**
 * The picker under an `@`: a page, stored as its `khizana:` reference, or a date such as
 * today, stored as its ISO day.
 */
export function MentionMenu({ editor, query, pages, ...picker }: MentionMenuProps) {
  const t = useTranslations("pages");
  const format = useFormatter();
  const now = useNow();
  const dates = dateOptions(query.text, now);
  const dateLabel = (option: DateOption) => {
    const date = format.dateTime(new Date(`${option.day}T00:00:00Z`), DATE_STYLE);
    return option.relative === null ? date : t(`dates.${option.relative}`, { date });
  };
  const titleOf = (page: PageTreeItem) => (page.title === "" ? t("untitled") : page.title);
  const matches = pages
    .filter((page) => titleOf(page).toLowerCase().includes(query.text))
    .slice(0, MAX_OPTIONS);

  function insert(node: { type: string; attrs: Record<string, string> }) {
    editor
      .chain()
      .focus()
      .deleteRange({ from: query.from, to: query.to })
      .insertContent([node, { type: "text", text: " " }])
      .run();
  }

  function choose(id: string) {
    const day = dateOfOption(id);
    if (day !== null) {
      insert({ type: DATE_NODE, attrs: { [DATE_ATTR]: day } });
      return;
    }
    const page = matches.find((candidate) => candidate.id === id);
    if (page === undefined) return;
    const attrs = {
      [MENTION_REF_ATTR]: formatRef(pageRef(page.id)),
      [MENTION_LABEL_ATTR]: titleOf(page),
    };
    insert({ type: MENTION_NODE, attrs });
  }

  return (
    <EditorPicker
      {...picker}
      editor={editor}
      emptyLabel={t("mentionEmpty")}
      listLabel={t("mentionMenu")}
      onChoose={choose}
      options={[
        ...dates.map((date) => ({ id: date.id, label: dateLabel(date), icon: CalendarDays })),
        ...matches.map((page) => ({ id: page.id, label: titleOf(page), icon: FileText })),
      ]}
      query={query}
    />
  );
}
