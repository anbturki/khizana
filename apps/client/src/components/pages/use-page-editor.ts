"use client";

import type { PageDoc } from "@khizana/shared/host";
import { fileContentPath } from "@khizana/shared/sent-links";
import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import { useEditor } from "@tiptap/react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef, useState } from "react";
import { editorExtensions } from "@/features/pages/blocks";
import { fromEditorDoc, sameBodyIgnoringIds, toEditorDoc } from "@/features/pages/codec";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { pagePath } from "@/lib/routes";
import { CodeBlockView } from "./code-block-view";
import type { PickerKeyHandler } from "./editor-picker";
import { embedPicker, type OpenPicker, samePicker, typedPicker } from "./editor-pickers";
import { EmbedView } from "./embeds/embed-view";
import { TableOfContentsView } from "./table-of-contents-view";

/** Files pasted or dropped into the body; `pos` is where a drop landed. */
export type FileDropHandler = (files: readonly File[], pos: number | null) => void;

export interface PageEditorOptions {
  readonly doc: PageDoc;
  readonly editable: boolean;
  readonly onChange: (doc: PageDoc) => void;
}

export interface PageEditorHandle {
  readonly editor: Editor | null;
  /** The `/`, `@` or embed picker the caret sits in, if any. */
  readonly picker: OpenPicker | null;
  /** Keys the editor hands the open picker first. */
  readonly pickerKeys: RefObject<PickerKeyHandler | null>;
  /** Set by whoever uploads files; pasted and dropped files go to it. */
  readonly fileDrops: RefObject<FileDropHandler | null>;
  /** Opens the embed picker at the caret. */
  readonly startEmbed: () => void;
  readonly stopEmbed: () => void;
  /** Whether the find and replace bar is open, and its controls. */
  readonly find: { readonly open: boolean; readonly show: () => void; readonly hide: () => void };
}

const DATE_STYLE = { dateStyle: "medium", timeZone: "UTC" } as const;

/** One editor for the page body, shared by the body, the toolbar and the outline. */
export function usePageEditor({ doc, editable, onChange }: PageEditorOptions): PageEditorHandle {
  const t = useTranslations("pages");
  const router = useRouter();
  const { workspace } = useWorkspace();
  const pickerKeys = useRef<PickerKeyHandler | null>(null);
  const fileDrops = useRef<FileDropHandler | null>(null);
  const embedAnchor = useRef<number | null>(null);
  const [picker, setPicker] = useState<OpenPicker | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const format = useFormatter();

  function openPicker(state: EditorState): OpenPicker | null {
    if (embedAnchor.current === null) return typedPicker(state);
    const embed = embedPicker(state, embedAnchor.current);
    if (embed === null) embedAnchor.current = null;
    return embed;
  }

  function showPicker(state: EditorState) {
    const next = openPicker(state);
    setPicker((previous) => (samePicker(previous, next) ? previous : next));
  }

  const editor = useEditor({
    extensions: editorExtensions({
      unsupportedLabel: t("unsupportedBlock"),
      fileUrl: (fileId) => fileContentPath(workspace.id, fileId),
      embedView: EmbedView,
      openPage: (pageId) => router.push(pagePath(workspace.slug, pageId)),
      onFiles: (_editor, files, pos) => fileDrops.current?.(files, pos),
      nodeViews: { codeBlock: CodeBlockView, tableOfContents: TableOfContentsView },
      formatDate: (isoDay) => format.dateTime(new Date(`${isoDay}T00:00:00Z`), DATE_STYLE),
      onFind: () => setFindOpen(true),
    }),
    content: toEditorDoc(doc),
    // Page data is fetched on the client only, so the editor never renders on the server; creating
    // it in the first render keeps a page switch from painting an empty body for a frame.
    immediatelyRender: true,
    editable,
    editorProps: {
      attributes: { "aria-label": t("editorLabel"), class: "page-body" },
      handleKeyDown: (_view, event) => pickerKeys.current?.(event) ?? false,
    },
    onUpdate: ({ editor: current }) => {
      const saved = fromEditorDoc(current.getJSON());
      if (saved === null || sameBodyIgnoringIds(saved, doc)) return;
      onChange(saved);
    },
    onTransaction: ({ editor: current, transaction }) => {
      if (embedAnchor.current !== null) {
        embedAnchor.current = transaction.mapping.map(embedAnchor.current);
      }
      showPicker(current.state);
    },
  });

  // useEditor keeps the editable flag it was created with, so a mode switch is applied here.
  useEffect(() => {
    if (editor === null || editor.isEditable === editable) return;
    editor.setEditable(editable, false);
  }, [editor, editable]);

  function startEmbed() {
    if (editor === null) return;
    embedAnchor.current = editor.state.selection.from;
    showPicker(editor.state);
  }

  function stopEmbed() {
    embedAnchor.current = null;
    if (editor !== null) showPicker(editor.state);
  }

  const find = { open: findOpen, show: () => setFindOpen(true), hide: () => setFindOpen(false) };
  return { editor, picker, pickerKeys, fileDrops, startEmbed, stopEmbed, find };
}
