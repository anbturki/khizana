"use client";

import type { Editor } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import { useRef, useState } from "react";
import type { PageTreeItem } from "@/features/pages/api";
import { BlockDragHandle } from "./block-drag-handle";
import { BlockUpload, type BlockUploadState } from "./block-upload";
import { CalloutToolbar } from "./callout-toolbar";
import { PICKERS } from "./editor-pickers";
import { type EmbedHost, EmbedHostProvider } from "./embeds/embed-host";
import { EmbedMenu } from "./embeds/embed-menu";
import { EmojiMenu } from "./emoji-menu";
import { FindBar } from "./find-bar";
import { ImageToolbar } from "./image-toolbar";
import { MentionMenu } from "./mention-menu";
import { SlashMenu } from "./slash-menu";
import { TableToolbar } from "./table-toolbar";
import type { PageEditorHandle } from "./use-page-editor";
import "./page-editor.css";

export interface PageEditorProps {
  readonly handle: PageEditorHandle & { readonly editor: Editor };
  /** False in read mode, or for a member who may only read: no pickers, uploads or moving blocks. */
  readonly editable: boolean;
  readonly upload: BlockUploadState;
  /** Pages an `@` mention or an embed may name. */
  readonly mentionTargets: readonly PageTreeItem[];
  /** The saved page the embeds in the body resolve against. */
  readonly embedHost: EmbedHost;
}

/**
 * The page body: blocks with stable ids, pickers for `/`, `@`, `:` and embeds, block toolbars,
 * find and replace, and a block handle.
 */
export function PageEditor({
  handle,
  editable,
  upload,
  mentionTargets,
  embedHost,
}: PageEditorProps) {
  const { editor, picker, pickerKeys, startEmbed, stopEmbed, find } = handle;
  const frame = useRef<HTMLDivElement>(null);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);

  if (!editable) {
    return (
      <EmbedHostProvider value={embedHost}>
        <EditorContent className="flex flex-1 flex-col" editor={editor} />
      </EmbedHostProvider>
    );
  }
  const open = picker !== null && picker.query.from !== dismissedAt ? picker : null;
  const shared = {
    editor,
    frame,
    keys: pickerKeys,
    onDismiss: () => {
      stopEmbed();
      setDismissedAt(open?.query.from ?? null);
    },
  };

  // The handle hangs in the gutter, so the text stays where it sat in read mode.
  return (
    <EmbedHostProvider value={embedHost}>
      <div className="flex flex-1 flex-col md:-ms-14">
        <div className="relative flex min-h-0 flex-1 flex-col md:ps-14" ref={frame}>
          {find.open ? <FindBar editor={editor} onClose={find.hide} /> : null}
          <BlockDragHandle editor={editor} />
          <EditorContent className="flex flex-1 flex-col" editor={editor} />
          <TableToolbar editor={editor} />
          <CalloutToolbar editor={editor} />
          <ImageToolbar editor={editor} />
          {open?.kind === PICKERS.slash ? (
            <SlashMenu
              {...shared}
              onEmbed={startEmbed}
              onUpload={upload.start}
              query={open.query}
            />
          ) : null}
          {open?.kind === PICKERS.mention ? (
            <MentionMenu {...shared} pages={mentionTargets} query={open.query} />
          ) : null}
          {open?.kind === PICKERS.emoji ? <EmojiMenu {...shared} query={open.query} /> : null}
          {open?.kind === PICKERS.embed ? (
            <EmbedMenu {...shared} onDone={stopEmbed} pages={mentionTargets} query={open.query} />
          ) : null}
          <BlockUpload upload={upload} />
        </div>
      </div>
    </EmbedHostProvider>
  );
}
