"use client";

import { PAGE_EMBED_NODE, PAGE_KIND, PAGE_LIMITS } from "@khizana/shared/host";
import type { Editor } from "@tiptap/core";
import { useTranslations } from "next-intl";
import { type RefObject, useState } from "react";
import type { PageDetail, PageTreeItem } from "@/features/pages/api";
import { embedCount, embedTargets, newEmbedAttrs } from "@/features/pages/embed-targets";
import { usePage } from "@/features/pages/hooks";
import type { SlashQuery } from "@/features/pages/slash";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { EditorPicker, type PickerKeyHandler, type PickerOption } from "../editor-picker";
import { PAGE_KIND_LOOKS } from "../page-kind-tile";

const MAX_OPTIONS = 8;
// Never a block id, so it cannot clash with a board or heading.
const WHOLE_PAGE = "~whole";
const KIND_ORDER = [PAGE_KIND.canvas, PAGE_KIND.doc] as const;

interface PickerFrame {
  readonly editor: Editor;
  readonly query: SlashQuery;
  readonly keys: RefObject<PickerKeyHandler | null>;
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly onDismiss: () => void;
}

function matches(label: string, query: SlashQuery): boolean {
  return label.toLowerCase().includes(query.text);
}

interface TargetStepProps extends PickerFrame {
  readonly page: PageDetail;
  readonly onDone: () => void;
}

function TargetStep({ page, onDone, ...picker }: TargetStepProps) {
  const t = useTranslations("pages");
  const { icon } = PAGE_KIND_LOOKS[page.kind];
  const whole =
    page.kind === PAGE_KIND.canvas ? t("embed.firstBoard") : t("embed.wholePageExcerpt");
  const targets = embedTargets(page, t("canvas.untitledBoard"));
  const options: PickerOption[] = [{ id: WHOLE_PAGE, label: whole }, ...targets]
    .filter((option) => matches(option.label, picker.query))
    .map((option) => ({ ...option, icon }));

  function choose(id: string) {
    const target = id === WHOLE_PAGE ? null : id;
    picker.editor
      .chain()
      .focus()
      .deleteRange({ from: picker.query.from, to: picker.query.to })
      .insertContent({ type: PAGE_EMBED_NODE, attrs: newEmbedAttrs(page, target) })
      .run();
    onDone();
  }

  return (
    <EditorPicker
      {...picker}
      emptyLabel={t("embed.pickEmpty")}
      listLabel={t("embed.pickTarget")}
      onChoose={choose}
      options={options.slice(0, MAX_OPTIONS)}
    />
  );
}

interface TargetLoaderProps extends PickerFrame {
  readonly pageId: string;
  readonly onDone: () => void;
}

function TargetLoader({ pageId, onDone, ...picker }: TargetLoaderProps) {
  const t = useTranslations("pages.embed");
  const { workspace } = useWorkspace();
  const chosen = usePage(workspace.id, pageId);
  const page = chosen.data?.id === pageId ? chosen.data : undefined;
  if (page !== undefined) return <TargetStep {...picker} onDone={onDone} page={page} />;
  return (
    <EditorPicker
      {...picker}
      emptyLabel={t("loadingTargets")}
      listLabel={t("pickTarget")}
      onChoose={() => undefined}
      options={[]}
    />
  );
}

export interface EmbedMenuProps extends PickerFrame {
  /** Pages that can be embedded, the current one left out. */
  readonly pages: readonly PageTreeItem[];
  readonly onDone: () => void;
}

/** Picks a page to embed, canvases first, then the board or section of it to show. */
export function EmbedMenu({ pages, onDone, ...picker }: EmbedMenuProps) {
  const t = useTranslations("pages");
  const [chosenId, setChosenId] = useState<string | null>(null);
  if (chosenId !== null) return <TargetLoader {...picker} onDone={onDone} pageId={chosenId} />;

  const titleOf = (page: PageTreeItem) => (page.title === "" ? t("untitled") : page.title);
  const atLimit = embedCount(picker.editor.state.doc) >= PAGE_LIMITS.embedsPerPage;
  const ordered = KIND_ORDER.flatMap((kind) => pages.filter((page) => page.kind === kind));
  const options = ordered
    .filter((page) => matches(titleOf(page), picker.query))
    .slice(0, MAX_OPTIONS)
    .map((page) => ({ id: page.id, label: titleOf(page), icon: PAGE_KIND_LOOKS[page.kind].icon }));
  const emptyLabel = atLimit
    ? t("embed.limit", { max: PAGE_LIMITS.embedsPerPage })
    : t("embed.pickEmpty");

  // The filter text typed so far is cleared, so the next step filters its own list.
  function choosePage(id: string) {
    const { from, to } = picker.query;
    picker.editor.chain().focus().deleteRange({ from, to }).run();
    setChosenId(id);
  }

  return (
    <EditorPicker
      {...picker}
      emptyLabel={emptyLabel}
      listLabel={t("embed.pickPage")}
      onChoose={choosePage}
      options={atLimit ? [] : options}
    />
  );
}
